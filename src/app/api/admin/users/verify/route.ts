import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, users } from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { requireRole } from "@/lib/auth/rbac";
import { validateCsrfRequest } from "@/lib/auth/csrf";
import { verifyPassword } from "@/lib/auth/password";

export async function POST(req: NextRequest) {
  const csrf = validateCsrfRequest(req);
  if (!csrf.valid && csrf.response) return csrf.response;
  await ensureDatabaseSeeded();
  const auth = await requireRole(req, ["SUPER_ADMIN"]);
  if (!auth.authorized) return auth.response;
  const body = await req.json();
  const [admin] = await db.select().from(users).where(eq(users.id, auth.context.user.id));
  if (admin.passwordHash && !(await verifyPassword(String(body.adminPassword || ""), admin.passwordHash))) return NextResponse.json({ error: "Enter your current password to confirm identity verification." }, { status: 403 });
  if (!Number.isInteger(body.userId) || !String(body.reason || "").trim()) return NextResponse.json({ error: "User ID and verification reason are required." }, { status: 400 });
  const [target] = await db.update(users).set({ emailVerified: new Date() }).where(eq(users.id, body.userId)).returning();
  if (!target) return NextResponse.json({ error: "User not found." }, { status: 404 });
  await db.insert(auditLog).values({ actorId: admin.id, actorEmail: admin.email, actorRole: admin.role, action: "STAFF_EMAIL_VERIFIED", entityType: "users", entityId: String(target.id), afterState: JSON.stringify({ reason: body.reason, email: target.email }) });
  return NextResponse.json({ ok: true, message: "Identity verified by staff. Student role can now be assigned after matching the admission email." });
}
