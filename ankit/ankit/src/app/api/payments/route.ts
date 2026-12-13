/**
 * Security Purpose:
 * Hardened payments mutation route (`/api/payments`).
 * - Enforces CSRF validation + server-side RBAC (`requireRole`).
 * - Strictly validates payloads via Zod `PaymentSchema`.
 * - Wraps mutations in PostgreSQL transactions (`db.transaction`).
 * - Writes before/after snapshots to the immutable `audit_log` table.
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { payments, students, notifications, auditLog } from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import { PaymentSchema } from "@/lib/validation/schemas";
import { requireRole } from "@/lib/auth/rbac";
import { validateCsrfRequest } from "@/lib/auth/csrf";
import { logSecurityEvent, logSafeError } from "@/lib/logger";

export async function POST(req: NextRequest) {
  try {
    const csrf = validateCsrfRequest(req);
    if (!csrf.valid && csrf.response) {
      return csrf.response;
    }

    await ensureDatabaseSeeded();
    const rawBody: unknown = await req.json();
    const parsed = PaymentSchema.parse(rawBody);

    // `mark_notifications_read` is allowed for any authenticated user;
    // all fee collection / invoice settlement mutations require SUPER_ADMIN or CO_ADMIN
    const allowedRoles =
      parsed.action === "mark_notifications_read"
        ? (["SUPER_ADMIN", "CO_ADMIN", "STUDENT"] as const)
        : (["SUPER_ADMIN", "CO_ADMIN"] as const);

    const authResult = await requireRole(req, [...allowedRoles]);
    if (!authResult.authorized) {
      return authResult.response;
    }

    const { user: actor, ip, userAgent } = authResult.context;
    const todayStr = new Date().toISOString().split("T")[0];

    if (parsed.action === "mark_notifications_read") {
      if (actor.role === "STUDENT" && actor.studentId) {
        await db
          .update(notifications)
          .set({ read: true })
          .where(eq(notifications.studentId, actor.studentId));
      } else {
        await db.update(notifications).set({ read: true });
      }
      return NextResponse.json({ ok: true });
    }

    if (parsed.action === "pay_invoice") {
      const updated = await db.transaction(async (tx) => {
        const existingRows = await tx
          .select()
          .from(payments)
          .where(eq(payments.id, parsed.paymentId));

        if (existingRows.length === 0) {
          return null;
        }

        const inv = existingRows[0];
        const newReceiptNo = inv.receiptNo.startsWith("INV-")
          ? inv.receiptNo.replace("INV-", "RCP-")
          : inv.receiptNo;

        const [settled] = await tx
          .update(payments)
          .set({
            status: "Paid",
            paidAt: todayStr,
            mode: parsed.mode || "UPI QR",
            receiptNo: newReceiptNo,
            markedBy: actor.name,
          })
          .where(eq(payments.id, parsed.paymentId))
          .returning();

        await tx
          .update(students)
          .set({ status: "Active" })
          .where(eq(students.id, inv.studentId));

        await tx.insert(notifications).values({
          studentId: inv.studentId,
          title: `Fee Receipt Generated — ${newReceiptNo}`,
          message: `Payment of ₹${inv.amount.toLocaleString(
            "en-IN"
          )} received via ${
            parsed.mode || "UPI QR"
          }. Official receipt ${newReceiptNo} is ready for download.`,
          type: "FEE_DUE",
          read: false,
        });

        await tx.insert(auditLog).values({
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "PAY_INVOICE",
          entityType: "payments",
          entityId: String(inv.id),
          beforeState: JSON.stringify({
            status: inv.status,
            receiptNo: inv.receiptNo,
          }),
          afterState: JSON.stringify({
            status: settled.status,
            receiptNo: settled.receiptNo,
            mode: settled.mode,
          }),
          ip,
          userAgent,
        });

        return settled;
      });

      if (!updated) {
        return NextResponse.json(
          { error: "Invoice not found." },
          { status: 404 }
        );
      }

      logSecurityEvent("PAYMENT_MUTATION", {
        action: "pay_invoice",
        paymentId: updated.id,
        actorId: actor.id,
        ip,
      });

      return NextResponse.json({ payment: updated });
    }

    if (parsed.action === "collect_fee") {
      const libAmt = parsed.libraryComponent;
      const hosAmt = parsed.hostelComponent;
      const totalAmt = libAmt + hosAmt;

      if (totalAmt <= 0 || totalAmt > 100000) {
        return NextResponse.json(
          { error: "Total fee amount must be between ₹1 and ₹1,00,000." },
          { status: 400 }
        );
      }

      const created = await db.transaction(async (tx) => {
        const isPaid = (parsed.status || "Paid") === "Paid";
        const allPay = await tx.select().from(payments);
        const seq = allPay.length + 1;
        const docYear = new Date().getFullYear();
        const receiptNo = `${isPaid ? "RCP" : "INV"}-${docYear}-${String(
          seq
        ).padStart(4, "0")}`;
        const qrRef = `UPI-SWL-${docYear}-${Math.floor(
          10000 + Math.random() * 90000
        )}`;

        const [newPay] = await tx
          .insert(payments)
          .values({
            studentId: parsed.studentId,
            invoiceNo: receiptNo,
            amount: totalAmt,
            purpose: hosAmt > 0 ? "Library Fee + Hostel Rent" : "Library Fee",
            period: parsed.billingCycle,
            libraryComponent: libAmt,
            hostelComponent: hosAmt,
            billingCycle: parsed.billingCycle,
            mode: parsed.mode || "UPI QR",
            status: isPaid ? "Paid" : "Pending",
            qrRef,
            paidAt: isPaid ? todayStr : null,
            dueDate: todayStr,
            receiptNo,
            markedBy: actor.name,
          })
          .returning();

        if (isPaid) {
          await tx
            .update(students)
            .set({ status: "Active" })
            .where(eq(students.id, parsed.studentId));
        }

        await tx.insert(notifications).values({
          studentId: parsed.studentId,
          title: isPaid
            ? `Payment Collected — ${receiptNo}`
            : `New Fee Invoice — ${receiptNo}`,
          message: `${
            isPaid ? "Collected" : "Generated invoice for"
          } ₹${totalAmt.toLocaleString("en-IN")} (${
            parsed.billingCycle
          }) via ${parsed.mode || "UPI QR"}.`,
          type: "FEE_DUE",
          read: false,
        });

        await tx.insert(auditLog).values({
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "COLLECT_FEE",
          entityType: "payments",
          entityId: String(newPay.id),
          beforeState: null,
          afterState: JSON.stringify({
            id: newPay.id,
            studentId: newPay.studentId,
            amount: newPay.amount,
            status: newPay.status,
            receiptNo: newPay.receiptNo,
          }),
          ip,
          userAgent,
        });

        return newPay;
      });

      logSecurityEvent("PAYMENT_MUTATION", {
        action: "collect_fee",
        paymentId: created.id,
        actorId: actor.id,
        ip,
      });

      return NextResponse.json({ payment: created });
    }

    if (parsed.action === "send_reminder") {
      const stuRows = await db
        .select()
        .from(students)
        .where(eq(students.id, parsed.studentId));
      const stuName = stuRows[0]?.name || "Scholar";
      const stuReg = stuRows[0]?.regNo || "LIB2025";

      const [notif] = await db
        .insert(notifications)
        .values({
          studentId: parsed.studentId,
          title: `Urgent Fee Due Reminder — ${stuReg}`,
          message: `Dear ${stuName}, your pending fee of ₹${parsed.amount.toLocaleString(
            "en-IN"
          )} (Due: ${
            parsed.dueDate || todayStr
          }) is awaiting settlement. Scan your dashboard UPI QR to pay instantly.`,
          type: "FEE_DUE",
          read: false,
        })
        .returning();

      return NextResponse.json({ notification: notif });
    }

    return NextResponse.json(
      { error: "Invalid payment action." },
      { status: 400 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || "Invalid payment payload." },
        { status: 400 }
      );
    }
    logSafeError("POST /api/payments", error);
    return NextResponse.json(
      { error: "Failed to process payment operation." },
      { status: 500 }
    );
  }
}
