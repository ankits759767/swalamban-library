import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { validateCsrfRequest } from "@/lib/auth/csrf";
import { issueToken, consumeToken } from "@/lib/auth/tokens";
import { emailConfigured, sendAccountEmail } from "@/lib/auth/email";
import { evaluatePasswordStrength, hashPassword } from "@/lib/auth/password";
import { getSessionUser } from "@/lib/auth/session";

const schema = z.object({ action: z.enum(["verify-request", "verify", "reset-request", "reset"]), email: z.string().email().optional(), token: z.string().max(128).optional(), password: z.string().max(256).optional() }).strict();
const attempts = new Map<string, { count: number; reset: number }>();

export async function POST(req: NextRequest) {
  const csrf = validateCsrfRequest(req);
  if (!csrf.valid && csrf.response) return csrf.response;
  try {
    await ensureDatabaseSeeded();
    const input = schema.parse(await req.json());
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0] || "local";
    const key = `${ip}:${input.action}`;
    const now = Date.now();
    const bucket = attempts.get(key);
    if (bucket && bucket.reset > now && bucket.count >= 10) return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 });
    attempts.set(key, { count: bucket && bucket.reset > now ? bucket.count + 1 : 1, reset: bucket && bucket.reset > now ? bucket.reset : now + 900_000 });
    if (input.action === "verify-request" || input.action === "reset-request") {
      const email = input.email?.trim().toLowerCase();
      if (!email) return NextResponse.json({ error: "Email is required." }, { status: 400 });
      const [user] = await db.select().from(users).where(eq(users.email, email));
      if (user && (input.action === "reset-request" || !user.emailVerified)) {
        const token = await issueToken(user.id, input.action === "verify-request" ? "verify" : "reset");
        const base = process.env.NEXTAUTH_URL || new URL(req.url).origin;
        const url = `${base}/account?mode=${input.action === "verify-request" ? "verify" : "reset"}&token=${token}`;
        if (emailConfigured()) await sendAccountEmail(email, input.action === "verify-request" ? "Verify your email" : "Reset your password", url, "Follow the secure link below to continue with your Swalamban account.");
        else if (process.env.NODE_ENV !== "production") console.info(`[account-mail] ${email}: ${url}`);
        else return NextResponse.json({ error: "Email service is not configured. Please contact reception for account recovery." }, { status: 503 });
      }
      return NextResponse.json({ ok: true, message: "If the account exists, a secure link has been sent. The link expires in 30 minutes." });
    }
    if (!input.token) return NextResponse.json({ error: "A valid token is required." }, { status: 400 });
    if (input.action === "verify") {
      const token = await consumeToken(input.token, "verify");
      if (!token) return NextResponse.json({ error: "This link is invalid or expired. Request a new one." }, { status: 400 });
      await db.update(users).set({ emailVerified: new Date() }).where(eq(users.id, token.userId));
      return NextResponse.json({ ok: true, message: "Email verified. Sign in, then ask reception to approve your student access." });
    }
    const strength = evaluatePasswordStrength(input.password || "");
    if (!strength.valid) return NextResponse.json({ error: strength.errors.join(" ") }, { status: 400 });
    const token = await consumeToken(input.token, "reset");
    if (!token) return NextResponse.json({ error: "This link is invalid or expired." }, { status: 400 });
    await db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash: await hashPassword(input.password!), failedLoginCount: 0, lockedUntil: null }).where(eq(users.id, token.userId));
      await tx.delete(sessions).where(eq(sessions.userId, token.userId));
    });
    return NextResponse.json({ ok: true, message: "Password updated. All previous sessions were signed out." });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message || "Invalid request." }, { status: 400 });
    console.error("Account email failed", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Account service unavailable. Please try again." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  await ensureDatabaseSeeded();
  const user = await getSessionUser(req);
  return NextResponse.json({ emailConfigured: emailConfigured(), emailVerified: Boolean(user?.emailVerified) });
}
