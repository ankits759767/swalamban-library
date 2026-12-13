/**
 * Idempotent account hygiene run on cold start:
 * disables the old published demo logins, unlinks student accounts that were
 * attached to someone else's record, and creates the first SUPER_ADMIN from env.
 */
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, sessions, users } from "@/db/schema";
import { evaluatePasswordStrength, hashPassword } from "@/lib/auth/password";

const RETIRED_LOGINS: Array<[email: string, password: string]> = [
  ["admin@crystaldesk.in", "Admin@123"],
  ["staff@crystaldesk.in", "Staff@123"],
  ["aarav.sharma@crystaldesk.in", "Student@123"],
];

async function retireDemoLogins(): Promise<void> {
  for (const [email, password] of RETIRED_LOGINS) {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) continue;
    await db
      .update(users)
      .set({ passwordHash: null, role: "VIEWER", studentId: null })
      .where(eq(users.id, user.id));
    await db.delete(sessions).where(eq(sessions.userId, user.id));
  }
}

async function unlinkMismatchedStudents(): Promise<void> {
  await db.execute(sql`
    UPDATE users SET role = 'VIEWER', student_id = NULL
    WHERE role = 'STUDENT' AND NOT EXISTS (
      SELECT 1 FROM students s
      WHERE s.id = users.student_id AND lower(s.email) = lower(users.email)
    )`);
}

async function ensureSuperAdmin(): Promise<void> {
  const email = process.env.INITIAL_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) return;
  const admins = await db.select().from(users).where(eq(users.role, "SUPER_ADMIN"));
  if (admins.length > 0) return;

  const password = process.env.INITIAL_SUPER_ADMIN_PASSWORD;
  if (password && !evaluatePasswordStrength(password).valid) {
    throw new Error("INITIAL_SUPER_ADMIN_PASSWORD does not meet the password policy.");
  }
  // Any password already on this address was set by an unverified party: replace it.
  const values = {
    role: "SUPER_ADMIN",
    studentId: null,
    passwordHash: password ? await hashPassword(password) : null,
    emailVerified: password ? new Date() : null,
  };
  const [admin] = await db
    .insert(users)
    .values({ name: "Library Owner", email, ...values })
    .onConflictDoUpdate({ target: users.email, set: values })
    .returning();
  await db.delete(sessions).where(eq(sessions.userId, admin.id));
  await db.insert(auditLog).values({
    actorEmail: "system",
    actorRole: "SYSTEM",
    action: "BOOTSTRAP_SUPER_ADMIN",
    entityType: "users",
    entityId: String(admin.id),
    afterState: JSON.stringify({ email, role: "SUPER_ADMIN" }),
  });
}

export async function bootstrapAccounts(): Promise<void> {
  await retireDemoLogins();
  await unlinkMismatchedStudents();
  await ensureSuperAdmin();
}
