/**
 * Security Purpose:
 * Hardened payment verification & settlement endpoint (`/api/payment/mark-paid`).
 * - Enforces CSRF validation + server-side RBAC (`SUPER_ADMIN` or `CO_ADMIN`, `refund` restricted to `SUPER_ADMIN`).
 * - Validates input via Zod `MarkPaidSchema`.
 * - Executes inside a PostgreSQL transaction (`db.transaction`) and writes before/after snapshots to `audit_log`.
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  payments,
  students,
  paymentLogs,
  auditLog,
  notifications,
} from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import { MarkPaidSchema } from "@/lib/validation/schemas";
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
    const parsed = MarkPaidSchema.parse(rawBody);

    // Refund requires SUPER_ADMIN; mark_paid allows SUPER_ADMIN or CO_ADMIN
    const allowedRoles =
      parsed.action === "refund"
        ? (["SUPER_ADMIN"] as const)
        : (["SUPER_ADMIN", "CO_ADMIN"] as const);

    const authResult = await requireRole(req, [...allowedRoles]);
    if (!authResult.authorized) {
      return authResult.response;
    }

    const { user: actor, ip, userAgent } = authResult.context;

    const existingRows = await db
      .select()
      .from(payments)
      .where(eq(payments.id, parsed.paymentId));

    if (existingRows.length === 0) {
      return NextResponse.json(
        { error: "Payment invoice not found." },
        { status: 404 }
      );
    }

    const inv = existingRows[0];
    const todayStr = new Date().toISOString().split("T")[0];

    if (parsed.action === "refund") {
      if (inv.status === "Refunded") {
        return NextResponse.json(
          { error: "This payment has already been refunded." },
          { status: 409 }
        );
      }

      const refunded = await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(payments)
          .set({
            status: "Refunded",
            notes: parsed.notes
              ? `${inv.notes ? inv.notes + " | " : ""}Refunded: ${parsed.notes}`
              : "Refunded by Admin",
            markedBy: actor.name,
          })
          .where(eq(payments.id, inv.id))
          .returning();

        await tx.insert(paymentLogs).values({
          paymentId: inv.id,
          action: "REFUNDED",
          byUser: actor.name,
          ip,
          details: `Refunded Invoice ${
            inv.invoiceNo || inv.receiptNo
          } (₹${inv.amount.toLocaleString("en-IN")})`,
        });

        await tx.insert(auditLog).values({
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "PAYMENT_REFUNDED",
          entityType: "payments",
          entityId: String(inv.id),
          beforeState: JSON.stringify({
            status: inv.status,
            amount: inv.amount,
          }),
          afterState: JSON.stringify({
            status: "Refunded",
            markedBy: actor.email,
          }),
          ip,
          userAgent,
        });

        await tx.insert(notifications).values({
          studentId: inv.studentId,
          title: `Payment Refunded — ${inv.receiptNo}`,
          message: `Your payment of ₹${inv.amount.toLocaleString(
            "en-IN"
          )} (${inv.receiptNo}) has been marked as Refunded.`,
          type: "FEE_DUE",
          read: false,
        });

        return updated;
      });

      logSecurityEvent("PAYMENT_MUTATION", {
        action: "refund",
        paymentId: inv.id,
        actorId: actor.id,
        ip,
      });

      return NextResponse.json({ payment: refunded });
    }

    // Prevent Duplicate "Mark as Paid"
    if (inv.status === "Paid") {
      return NextResponse.json(
        {
          error: `Invoice ${
            inv.invoiceNo || inv.receiptNo
          } is already marked as PAID (${
            inv.receiptNo
          }). Paid QR codes are locked and cannot be reused.`,
        },
        { status: 409 }
      );
    }

    const receiptNo = `RCPT-${new Date().getFullYear()}-${String(inv.id).padStart(4, "0")}`;
    const cleanUtr =
      parsed.utr && parsed.utr.trim()
        ? parsed.utr.trim()
        : `UTR${Date.now().toString().slice(-8)}`;

    const txResult = await db.transaction(async (tx) => {
      const [updatedPayment] = await tx
        .update(payments)
        .set({
          status: "Paid",
          mode: parsed.mode || "UPI",
          utr: cleanUtr,
          paidAt: todayStr,
          receiptNo,
          markedBy: actor.name,
          notes: parsed.notes || inv.notes || `Verified via ${parsed.mode}`,
        })
        .where(eq(payments.id, inv.id))
        .returning();

      const stuRows = await tx
        .select()
        .from(students)
        .where(eq(students.id, inv.studentId));
      let updatedStudent = stuRows[0] || null;

      if (updatedStudent) {
        let nextExpiry = updatedStudent.expiryDate;
        const isRenewalOrFee =
          (inv.purpose || "").toLowerCase().includes("renewal") ||
          (inv.purpose || "").toLowerCase().includes("library");

        if (isRenewalOrFee) {
          const baseDate = new Date(
            updatedStudent.expiryDate > todayStr
              ? updatedStudent.expiryDate
              : todayStr
          );
          baseDate.setMonth(baseDate.getMonth() + 1);
          nextExpiry = baseDate.toISOString().split("T")[0];
        }

        const [stuAfter] = await tx
          .update(students)
          .set({
            status: "Active",
            expiryDate: nextExpiry,
          })
          .where(eq(students.id, updatedStudent.id))
          .returning();
        updatedStudent = stuAfter;
      }

      await tx.insert(paymentLogs).values({
        paymentId: inv.id,
        action: "MARKED_PAID",
        byUser: actor.name,
        ip,
        details: `Marked ${
          inv.invoiceNo || receiptNo
        } as PAID (₹${inv.amount.toLocaleString("en-IN")}) via ${
          parsed.mode
        } • UTR: ${cleanUtr} • Receipt: ${receiptNo}`,
      });

      await tx.insert(auditLog).values({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "MARK_PAYMENT_PAID",
        entityType: "payments",
        entityId: String(inv.id),
        beforeState: JSON.stringify({
          status: inv.status,
          receiptNo: inv.receiptNo,
        }),
        afterState: JSON.stringify({
          status: "Paid",
          receiptNo,
          utr: cleanUtr,
          mode: parsed.mode,
        }),
        ip,
        userAgent,
      });

      await tx.insert(notifications).values({
        studentId: inv.studentId,
        title: `Payment Verified & Receipt Ready — ${receiptNo}`,
        message: `Thank you ${
          updatedStudent?.name || "Scholar"
        }! Your payment of ₹${inv.amount.toLocaleString("en-IN")} (${
          inv.purpose || "Library Fee"
        }) is verified via ${
          parsed.mode
        } (Ref: ${cleanUtr}). Official Receipt ${receiptNo} is ready for download.`,
        type: "FEE_DUE",
        read: false,
      });

      return { payment: updatedPayment, student: updatedStudent };
    });

    logSecurityEvent("PAYMENT_MUTATION", {
      action: "mark_paid",
      paymentId: inv.id,
      receiptNo,
      actorId: actor.id,
      ip,
    });

    return NextResponse.json(txResult);
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || "Invalid verification payload." },
        { status: 400 }
      );
    }
    logSafeError("POST /api/payment/mark-paid", error);
    return NextResponse.json(
      { error: "Failed to mark payment as paid." },
      { status: 500 }
    );
  }
}
