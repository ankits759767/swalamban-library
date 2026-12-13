/**
 * Role management. SUPER_ADMIN only, verified against the database.
 * Records who, whom, old role, new role, time and IP in `audit_log`.
 */
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import { db } from "@/db";
import { auditLog, students, users } from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { requireRole } from "@/lib/auth/rbac";
import { validateCsrfRequest } from "@/lib/auth/csrf";
import { verifyPassword } from "@/lib/auth/password";
import { AdminRoleChangeSchema } from "@/lib/validation/schemas";
import { logSafeError, logSecurityEvent } from "@/lib/logger";

function fail(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: NextRequest) {
  try {
    const csrf = validateCsrfRequest(req);
    if (!csrf.valid && csrf.response) return csrf.response;
    await ensureDatabaseSeeded();

    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if (!auth.authorized) return auth.response;
    const { user: actor, ip, userAgent } = auth.context;

    const input = AdminRoleChangeSchema.parse(await req.json());

    // Step-up check for admins who have a password (Google-only admins do not).
    const [self] = await db.select().from(users).where(eq(users.id, actor.id));
    if (self.passwordHash && !(await verifyPassword(input.adminPassword ?? "", self.passwordHash))) {
      return fail("Enter your current password to confirm this change.", 403);
    }

    const [target] = await db.select().from(users).where(eq(users.id, input.targetUserId));
    if (!target) return fail("User not found.", 404);
    if (target.role === "SUPER_ADMIN") return fail("SUPER_ADMIN accounts cannot be changed here.", 403);

    let studentId: number | null = null;
    if (input.newRole === "STUDENT") {
      const matches = await db.select().from(students).where(eq(students.email, target.email));
      if (!target.emailVerified || matches.length !== 1) {
        return fail(
          "STUDENT needs a Google-verified account whose email matches exactly one student record.",
          409
        );
      }
      studentId = matches[0].id;
    }

    await db.transaction(async (tx) => {
      await tx.update(users).set({ role: input.newRole, studentId }).where(eq(users.id, target.id));
      await tx.insert(auditLog).values({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "ADMIN_ROLE_CHANGE",
        entityType: "users",
        entityId: String(target.id),
        beforeState: JSON.stringify({ email: target.email, role: target.role }),
        afterState: JSON.stringify({ email: target.email, role: input.newRole, reason: input.reason }),
        ip,
        userAgent,
      });
    });

    logSecurityEvent("ROLE_CHANGED", {
      actorId: actor.id,
      targetUserId: target.id,
      previousRole: target.role,
      newRole: input.newRole,
      ip,
    });

    return NextResponse.json({
      ok: true,
      message: `${target.email}: ${target.role} → ${input.newRole}`,
    });
  } catch (error) {
    if (error instanceof ZodError) return fail(error.issues[0]?.message ?? "Invalid request.", 400);
    logSafeError("POST /api/admin/users/role", error);
    return fail("Role change failed.", 500);
  }
}
