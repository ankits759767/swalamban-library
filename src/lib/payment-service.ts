import { and, eq, isNotNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, hostelBeds, notifications, paymentLogs, payments, seats, students } from "@/db/schema";
import { validateUtr } from "@/lib/safe-data";
import { HOLD_MINUTES } from "@/lib/reservations";
import type { SessionUser } from "@/types/app";

export class PaymentError extends Error { constructor(message: string, public status = 400) { super(message); } }

export async function settlePayment(input: { paymentId: number; actor: SessionUser; mode: string; utr?: string; notes?: string; ip: string; userAgent: string }) {
  const result = await db.transaction(async (tx) => {
    const [inv] = await tx.select().from(payments).where(eq(payments.id, input.paymentId)).for("update");
    if (!inv) throw new PaymentError("Payment invoice not found.", 404);
    if (inv.status === "Paid") throw new PaymentError("This invoice is already paid. Duplicate settlement blocked.", 409);
    if (inv.status === "Refunded") throw new PaymentError("Refunded invoices cannot be settled again.", 409);
    const utr = validateUtr(input.mode, input.utr || inv.utr || "");
    if (utr) {
      const [duplicate] = await tx.select({ id: payments.id }).from(payments).where(and(eq(payments.utr, utr), ne(payments.id, inv.id), isNotNull(payments.utr)));
      if (duplicate) throw new PaymentError("This transaction reference is already recorded for another invoice.", 409);
    }
    const today = new Date().toISOString().split("T")[0];
    const receiptNo = `RCP-${new Date().getFullYear()}-${String(inv.id).padStart(6, "0")}`;
    const [payment] = await tx.update(payments).set({ status: "Paid", mode: input.mode, utr, paidAt: today, receiptNo, markedBy: input.actor.name, notes: input.notes || inv.notes || `Manually verified via ${input.mode}` }).where(eq(payments.id, inv.id)).returning();
    const [student] = await tx.select().from(students).where(eq(students.id, inv.studentId)).for("update");
    if (student?.status === "Pending" && student.createdAt.getTime() < Date.now() - HOLD_MINUTES * 60_000) throw new PaymentError("Reservation expired. Please submit a new admission.", 409);
    if (student) {
      let expiryDate = student.expiryDate;
      if ((inv.purpose || "").toLowerCase().includes("renewal") || (inv.purpose || "").toLowerCase().includes("library")) {
        const months = inv.billingCycle?.includes("Half-Yearly") ? 6 : inv.billingCycle?.includes("Quarterly") ? 3 : 1;
        const date = new Date(student.expiryDate > today ? student.expiryDate : today);
        date.setMonth(date.getMonth() + months);
        expiryDate = date.toISOString().split("T")[0];
      }
      await tx.update(students).set({ status: "Active", expiryDate }).where(eq(students.id, student.id));
      if (student.seatId) await tx.update(seats).set({ status: "Occupied" }).where(eq(seats.id, student.seatId));
      if (student.hostelBedId) await tx.update(hostelBeds).set({ status: "Occupied", studentId: student.id }).where(eq(hostelBeds.id, student.hostelBedId));
    }
    await tx.insert(paymentLogs).values({ paymentId: inv.id, action: "MARKED_PAID", byUser: input.actor.name, ip: input.ip, details: `Manual verification: ${input.mode}; reference: ${utr || "Cash, no UTR"}; receipt ${receiptNo}` });
    await tx.insert(auditLog).values({ actorId: input.actor.id, actorEmail: input.actor.email, actorRole: input.actor.role, action: "MARK_PAYMENT_PAID", entityType: "payments", entityId: String(inv.id), beforeState: JSON.stringify({ status: inv.status, receiptNo: inv.receiptNo }), afterState: JSON.stringify({ status: "Paid", receiptNo, utr, mode: input.mode }), ip: input.ip, userAgent: input.userAgent });
    await tx.insert(notifications).values({ studentId: inv.studentId, title: `Payment verified — ${receiptNo}`, message: `Your payment of ₹${inv.amount} was manually verified by staff. Receipt ${receiptNo} is ready.`, type: "FEE_DUE" });
    return { payment, student: student ? { ...student, status: "Active" } : null };
  });
  return result;
}
