/**
 * Security Purpose:
 * Hardened Receipt retrieval endpoint (`/api/payment/receipt/[id]`).
 * - Requires authenticated session via `requireRole`.
 * - Enforces object-level authorization (IDOR prevention): a STUDENT can only
 *   access receipts where `payment.studentId === caller.studentId`.
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  payments,
  students,
  seats,
  shifts,
  settings,
  paymentLogs,
} from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { eq, desc } from "drizzle-orm";
import { requireRole } from "@/lib/auth/rbac";
import { publicStudent } from "@/lib/safe-data";
import { logSafeError } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDatabaseSeeded();
    const authResult = await requireRole(req, [
      "SUPER_ADMIN",
      "CO_ADMIN",
      "STUDENT",
    ]);
    if (!authResult.authorized) {
      return authResult.response;
    }

    const caller = authResult.context.user;
    const { id } = await context.params;
    const paymentId = Number(id);

    if (!paymentId || Number.isNaN(paymentId)) {
      return NextResponse.json(
        { error: "Valid Payment ID is required." },
        { status: 400 }
      );
    }

    const payRows = await db
      .select()
      .from(payments)
      .where(eq(payments.id, paymentId));

    if (payRows.length === 0) {
      return NextResponse.json(
        { error: "Receipt / Payment not found." },
        { status: 404 }
      );
    }

    const payment = payRows[0];

    // Prevent IDOR: STUDENT can only view their own payment receipts
    if (
      caller.role === "STUDENT" &&
      payment.studentId !== caller.studentId
    ) {
      return NextResponse.json(
        { error: "Not authorized to view this receipt." },
        { status: 403 }
      );
    }

    const [stuRows, allSettings, logs] = await Promise.all([
      db.select().from(students).where(eq(students.id, payment.studentId)),
      db.select().from(settings),
      caller.role === "STUDENT"
        ? Promise.resolve([])
        : db
            .select()
            .from(paymentLogs)
            .where(eq(paymentLogs.paymentId, payment.id))
            .orderBy(desc(paymentLogs.id)),
    ]);

    const student = stuRows[0] ? publicStudent(stuRows[0], caller.role) : null;
    let seatNumber = "Unassigned";
    let shiftName = "Not assigned";

    if (student?.seatId) {
      const seatRows = await db
        .select()
        .from(seats)
        .where(eq(seats.id, student.seatId));
      if (seatRows.length > 0) seatNumber = seatRows[0].seatNumber;
    }

    if (student?.shiftId) {
      const shiftRows = await db
        .select()
        .from(shifts)
        .where(eq(shifts.id, student.shiftId));
      if (shiftRows.length > 0) shiftName = shiftRows[0].name;
    }

    const settingsMap: Record<string, string> = {};
    for (const s of allSettings) {
      if (s.key !== "razorpay_key_secret" && (caller.role !== "STUDENT" || !["razorpay_key_id", "bank_ifsc"].includes(s.key))) {
        settingsMap[s.key] = s.value;
      }
    }

    return NextResponse.json({
      payment,
      student,
      seatNumber,
      shiftName,
      settings: settingsMap,
      logs,
    });
  } catch (error) {
    logSafeError("GET /api/payment/receipt/[id]", error);
    return NextResponse.json(
      { error: "Failed to load receipt details." },
      { status: 500 }
    );
  }
}
