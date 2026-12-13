/**
 * Email/password fallback and logout.
 * CSRF check, IP rate limit, account lockout, server-forced VIEWER on signup,
 * and a database session in an httpOnly SameSite=Strict cookie.
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { users, auditLog } from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import {
  AuthPayloadSchema,
} from "@/lib/validation/schemas";
import {
  evaluatePasswordStrength,
  hashPassword,
  verifyPassword,
} from "@/lib/auth/password";
import { createSession, destroySession } from "@/lib/auth/session";
import { validateCsrfRequest } from "@/lib/auth/csrf";
import { extractRequestMeta } from "@/lib/auth/rbac";
import { logSecurityEvent, logSafeError } from "@/lib/logger";
import { issueToken } from "@/lib/auth/tokens";
import { emailConfigured, sendAccountEmail } from "@/lib/auth/email";
import { setupHint } from "@/lib/setupHint";
import { UserRole } from "@/types/app";

interface RateBucket {
  count: number;
  resetAt: number;
}

const loginRateMap = new Map<string, RateBucket>();
const signupRateMap = new Map<string, RateBucket>();

function checkIpRateLimit(
  store: Map<string, RateBucket>,
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry || now >= entry.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: Math.ceil(windowMs / 1000) };
  }

  if (entry.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  entry.count += 1;
  store.set(key, entry);
  return {
    allowed: true,
    retryAfterSec: Math.ceil((entry.resetAt - now) / 1000),
  };
}

export async function POST(req: NextRequest) {
  const { ip, userAgent } = extractRequestMeta(req);

  try {
    // 1. Validate Double-Submit CSRF Token
    const csrf = validateCsrfRequest(req);
    if (!csrf.valid && csrf.response) {
      return csrf.response;
    }

    await ensureDatabaseSeeded();
    const rawBody: unknown = await req.json();
    const parsed = AuthPayloadSchema.parse(rawBody);

    // =========================================================================
    // ACTION 1: LOGOUT
    // =========================================================================
    if (parsed.action === "logout") {
      const res = NextResponse.json({ ok: true, message: "Signed out safely." });
      await destroySession(req, res);
      logSecurityEvent("AUTH_LOGOUT", { ip, userAgent });
      return res;
    }

    // =========================================================================
    // ACTION 2: LOGIN (60 / 15 min per network address, 10 / 15 min per email)
    // =========================================================================
    if (parsed.action === "login") {
      const ipRate = checkIpRateLimit(
        loginRateMap,
        `login_${ip}`,
        60,
        15 * 60 * 1000
      );
      const emailRate = checkIpRateLimit(
        loginRateMap,
        `login_${ip}_${parsed.email.toLowerCase().trim()}`,
        10,
        15 * 60 * 1000
      );
      const rate = !ipRate.allowed ? ipRate : emailRate;
      if (!rate.allowed) {
        logSecurityEvent("RATE_LIMIT_EXCEEDED", {
          endpoint: "/api/auth (login)",
          ip,
          retryAfterSec: rate.retryAfterSec,
        });
        return NextResponse.json(
          {
            error: `Too many login attempts. Please wait ${rate.retryAfterSec} seconds.`,
          },
          { status: 429 }
        );
      }

      const cleanEmail = parsed.email.toLowerCase().trim();
      const foundUsers = await db
        .select()
        .from(users)
        .where(eq(users.email, cleanEmail));

      if (foundUsers.length === 0) {
        logSecurityEvent("AUTH_LOGIN_FAILED", {
          email: cleanEmail,
          reason: "user_not_found",
          ip,
        });
        return NextResponse.json(
          { error: "Invalid credentials" },
          { status: 401 }
        );
      }

      const user = foundUsers[0];

      // Check if account is currently locked
      if (
        user.lockedUntil &&
        new Date(user.lockedUntil).getTime() > Date.now()
      ) {
        logSecurityEvent("AUTH_ACCOUNT_LOCKED", {
          userId: user.id,
          email: user.email,
          ip,
        });
        return NextResponse.json(
          {
            error:
              "Account is temporarily locked due to multiple failed login attempts. Try again in 15 minutes.",
          },
          { status: 423 }
        );
      }

      const validPassword = await verifyPassword(
        parsed.password,
        user.passwordHash ?? ""
      );

      if (!validPassword) {
        const nextFailedCount = (user.failedLoginCount || 0) + 1;
        const shouldLock = nextFailedCount >= 5;
        const lockUntilDate = shouldLock
          ? new Date(Date.now() + 15 * 60 * 1000)
          : null;

        await db
          .update(users)
          .set({
            failedLoginCount: nextFailedCount,
            lockedUntil: lockUntilDate,
          })
          .where(eq(users.id, user.id));

        logSecurityEvent("AUTH_LOGIN_FAILED", {
          userId: user.id,
          email: user.email,
          failedCount: nextFailedCount,
          locked: shouldLock,
          ip,
        });

        return NextResponse.json(
          { error: "Invalid credentials" },
          { status: 401 }
        );
      }

      // Reset failed_login_count and record last_login_ip
      await db
        .update(users)
        .set({
          failedLoginCount: 0,
          lockedUntil: null,
          lastLoginIp: ip,
        })
        .where(eq(users.id, user.id));

      const sessionUser = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role as UserRole,
        studentId: user.studentId,
      };

      await db.insert(auditLog).values({
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: "USER_LOGIN",
        entityType: "users",
        entityId: String(user.id),
        beforeState: null,
        afterState: JSON.stringify({ lastLoginIp: ip }),
        ip,
        userAgent,
      });

      logSecurityEvent("AUTH_LOGIN_SUCCESS", {
        userId: user.id,
        role: user.role,
        ip,
      });

      const res = NextResponse.json({ user: sessionUser });
      await createSession(res, user.id);
      return res;
    }

    // =========================================================================
    // ACTION 3: SIGNUP (20 / hr per network address, FORCES role = "VIEWER")
    // =========================================================================
    if (parsed.action === "signup") {
      const rate = checkIpRateLimit(
        signupRateMap,
        `signup_${ip}`,
        20,
        60 * 60 * 1000
      );
      if (!rate.allowed) {
        logSecurityEvent("RATE_LIMIT_EXCEEDED", {
          endpoint: "/api/auth (signup)",
          ip,
          retryAfterSec: rate.retryAfterSec,
        });
        return NextResponse.json(
          {
            error:
              "Too many sign-ups from this network. Please try again later.",
          },
          { status: 429 }
        );
      }

      const pwdEvaluation = evaluatePasswordStrength(parsed.password);
      if (!pwdEvaluation.valid) {
        return NextResponse.json(
          { error: pwdEvaluation.errors.join(" ") },
          { status: 400 }
        );
      }

      const cleanEmail = parsed.email.toLowerCase().trim();
      const existing = await db
        .select()
        .from(users)
        .where(eq(users.email, cleanEmail));

      if (existing.length > 0) {
        return NextResponse.json(
          { error: "Unable to register account with provided details." },
          { status: 409 }
        );
      }

      const passwordHash = await hashPassword(parsed.password);

      // The role is decided here. The request schema has no `role` field.
      const forcedRole: UserRole = "VIEWER";

      const [created] = await db
        .insert(users)
        .values({
          name: parsed.name.trim(),
          email: cleanEmail,
          passwordHash,
          role: forcedRole,
          failedLoginCount: 0,
          lastLoginIp: ip,
        })
        .returning();

      const sessionUser = {
        id: created.id,
        name: created.name,
        email: created.email,
        role: forcedRole,
        studentId: created.studentId,
      };

      await db.insert(auditLog).values({
        actorId: created.id,
        actorEmail: created.email,
        actorRole: forcedRole,
        action: "USER_SIGNUP",
        entityType: "users",
        entityId: String(created.id),
        beforeState: null,
        afterState: JSON.stringify({
          id: created.id,
          email: created.email,
          role: forcedRole,
        }),
        ip,
        userAgent,
      });

      logSecurityEvent("AUTH_SIGNUP", {
        userId: created.id,
        role: forcedRole,
        ip,
      });

      const token = await issueToken(created.id, "verify");
      let verificationSent = false;
      if (emailConfigured()) {
        try { verificationSent = await sendAccountEmail(created.email, "Verify your Swalamban account", `${process.env.NEXTAUTH_URL || req.nextUrl.origin}/account?mode=verify&token=${token}`, "Verify your email to enable student access."); } catch { /* Account remains usable as viewer; resend is available. */ }
      }
      const res = NextResponse.json({ user: sessionUser, verificationSent }, { status: 201 });
      await createSession(res, created.id);
      return res;
    }

    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error:
            error.issues[0]?.message || "Invalid input fields in request.",
        },
        { status: 400 }
      );
    }
    logSafeError("POST /api/auth", error, { ip });
    return NextResponse.json(
      { error: setupHint(error) ?? "Sign-in is temporarily unavailable. Please try again in a moment." },
      { status: 500 }
    );
  }
}
