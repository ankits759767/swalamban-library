import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, hostelBeds, payments, seats, students } from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { expireReservations } from "@/lib/reservations";
import { requireRole } from "@/lib/auth/rbac";
import { validateCsrfRequest } from "@/lib/auth/csrf";

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await ensureDatabaseSeeded();
  return NextResponse.json({ released: await expireReservations() });
}

export async function DELETE(req: NextRequest) {
  const csrf = validateCsrfRequest(req);
  if (!csrf.valid && csrf.response) return csrf.response;
  await ensureDatabaseSeeded();
  const auth = await requireRole(req, ["SUPER_ADMIN", "CO_ADMIN"]);
  if (!auth.authorized) return auth.response;
  const id = Number(req.nextUrl.searchParams.get("studentId"));
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: "Valid student ID required." }, { status: 400 });
  try {
  await db.transaction(async (tx) => {
    const [student] = await tx.select().from(students).where(eq(students.id, id)).for("update");
    if (!student || student.status !== "Pending") throw new Error("Only pending reservations can be cancelled.");
    const [paid] = await tx.select().from(payments).where(and(eq(payments.studentId, id), eq(payments.status, "Paid")));
    if (paid) throw new Error("Paid admissions cannot be cancelled here.");
    if (student.seatId) await tx.update(seats).set({ status: "Available" }).where(eq(seats.id, student.seatId));
    if (student.hostelBedId) await tx.update(hostelBeds).set({ status: "Available", studentId: null }).where(eq(hostelBeds.id, student.hostelBedId));
    await tx.update(students).set({ status: "Cancelled", seatId: null, hostelRoomId: null, hostelBedId: null }).where(eq(students.id, id));
    await tx.update(payments).set({ status: "Cancelled" }).where(and(eq(payments.studentId, id), eq(payments.status, "Pending")));
    await tx.insert(auditLog).values({ actorId: auth.context.user.id, actorEmail: auth.context.user.email, actorRole: auth.context.user.role, action: "RESERVATION_CANCELLED", entityType: "students", entityId: String(id), afterState: JSON.stringify({ status: "Cancelled" }) });
  });
  return NextResponse.json({ ok: true });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Cannot cancel reservation." }, { status: 409 }); }
}
