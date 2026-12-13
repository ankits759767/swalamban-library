/**
 * Security Purpose:
 * Hardened Payment Receive QR creation & settings endpoint (`/api/payment/create`).
 * - Enforces Double-Submit CSRF verification (`validateCsrfRequest`).
 * - Enforces server-side RBAC via `requireRole` (queries DB user role).
 * - Restricts `save_settings` strictly to `SUPER_ADMIN` (CO_ADMIN cannot mutate UPI settings).
 * - Validates all inputs via strict Zod schemas and writes to `audit_log`.
 */
import { NextRequest, NextResponse } from "next/server";
import { db, pool } from "@/db";
import {
  payments,
  students,
  settings,
  paymentSettings,
  paymentLogs,
  auditLog,
  notifications,
} from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import {
  SavePaymentSettingsSchema,
  StudentClaimPaidSchema,
  CreateBulkPaymentQrSchema,
  CreateSinglePaymentQrSchema,
} from "@/lib/validation/schemas";
import {
  validatePaymentAmount,
  validateUpiId,
  checkQrRateLimit,
} from "@/lib/upi/validate";
import {
  generateUPIString,
  generateSignedInvoiceToken,
} from "@/lib/upi/generateUPIString";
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
    const rawBody = (await req.json()) as Record<string, unknown>;
    const action = String(rawBody.action || "create_single");

    // 1. Save Admin Payment Settings — STRICTLY SUPER_ADMIN ONLY
    if (action === "save_settings") {
      const authResult = await requireRole(req, ["SUPER_ADMIN"]);
      if (!authResult.authorized) {
        return authResult.response;
      }
      const { user: actor, ip, userAgent } = authResult.context;

      const parsed = SavePaymentSettingsSchema.parse(rawBody);
      const {
        upi_id,
        display_name,
        bank_account_name,
        bank_ifsc,
        qr_color,
        qr_logo_url,
        razorpay_key_id,
        razorpay_key_secret,
        library_address,
        library_phone,
      } = parsed.settings;

      const upiValidation = validateUpiId(upi_id);
      if (!upiValidation.valid) {
        return NextResponse.json(
          { error: upiValidation.error },
          { status: 400 }
        );
      }

      const entries: Array<[string, string]> = [
        ["upi_id", upi_id],
        ["display_name", display_name],
        ["bank_account_name", bank_account_name],
        ["bank_ifsc", bank_ifsc.toUpperCase()],
        ["qr_color", qr_color],
        ["qr_logo_url", qr_logo_url],
        ["razorpay_key_id", razorpay_key_id],
        ["library_address", library_address],
        ["library_phone", library_phone],
      ];

      if (razorpay_key_secret && razorpay_key_secret !== "••••••••") {
        entries.push(["razorpay_key_secret", razorpay_key_secret]);
      }

      for (const [k, v] of entries) {
        await pool.query(
          `INSERT INTO settings (key, value, updated_at)
           VALUES ($1, $2, NOW())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
          [k, v]
        );
      }

      await db.update(paymentSettings).set({ upiId: upi_id }).where(eq(paymentSettings.id, 1));

      await db.insert(paymentLogs).values({
        paymentId: null,
        action: "SETTINGS_UPDATED",
        byUser: actor.name,
        ip,
        details: `Updated UPI Receiver ID to ${upi_id} (${display_name})`,
      });

      await db.insert(auditLog).values({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "UPDATE_PAYMENT_SETTINGS",
        entityType: "settings",
        entityId: "upi_id",
        beforeState: null,
        afterState: JSON.stringify({ upi_id, display_name }),
        ip,
        userAgent,
      });

      logSecurityEvent("SETTINGS_MUTATION", {
        actorId: actor.id,
        upi_id,
        ip,
      });

      return NextResponse.json({
        ok: true,
        message: "Payment Receive QR Settings saved to database.",
      });
    }

    // 2. Student "I have paid" notification claim
    if (action === "student_claimed_paid") {
      const authResult = await requireRole(req, [
        "SUPER_ADMIN",
        "CO_ADMIN",
        "STUDENT",
      ]);
      if (!authResult.authorized) {
        return authResult.response;
      }
      const { user: actor, ip, userAgent } = authResult.context;
      const parsed = StudentClaimPaidSchema.parse(rawBody);

      if (actor.role === "STUDENT") {
        const [owned] = await db
          .select()
          .from(payments)
          .where(eq(payments.id, parsed.paymentId));
        if (!owned || owned.studentId !== actor.studentId) {
          return NextResponse.json({ error: "Not authorized for this invoice." }, { status: 403 });
        }
      }

      await db.insert(paymentLogs).values({
        paymentId: parsed.paymentId,
        action: "STUDENT_CLAIMED_PAID",
        byUser: actor.name,
        ip,
        details: `Student clicked "I Have Paid" for Invoice ${parsed.invoiceNo}${
          parsed.utrHint ? ` (Ref: ${parsed.utrHint})` : ""
        }`,
      });

      await db.insert(auditLog).values({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "STUDENT_CLAIMED_PAID",
        entityType: "payments",
        entityId: String(parsed.paymentId),
        beforeState: JSON.stringify({ status: "Pending" }),
        afterState: JSON.stringify({
          claimedBy: actor.email,
          invoiceNo: parsed.invoiceNo,
        }),
        ip,
        userAgent,
      });

      await db.insert(notifications).values({
        studentId: null,
        title: `Payment Verification Requested — ${parsed.invoiceNo}`,
        message: `${parsed.studentName} has completed UPI scan for ${
          parsed.invoiceNo
        }${
          parsed.utrHint ? ` (UTR: ${parsed.utrHint})` : ""
        }. Please verify in your UPI app and click "Mark as Paid".`,
        type: "FEE_DUE",
        read: false,
      });

      return NextResponse.json({
        ok: true,
        message:
          "Admin has been notified! Your payment will be verified and receipt generated shortly.",
      });
    }

    // 3 & 4: QR Generation requires SUPER_ADMIN or CO_ADMIN
    const authResult = await requireRole(req, ["SUPER_ADMIN", "CO_ADMIN"]);
    if (!authResult.authorized) {
      return authResult.response;
    }
    const { user: actor, ip, userAgent } = authResult.context;

    // Rate-limit check (10 requests per minute per admin)
    const rateCheck = checkQrRateLimit(`${actor.id}_${ip}`);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `Too many requests. Please try again in ${rateCheck.resetInSec} seconds.`,
        },
        { status: 429 }
      );
    }

    const allSettings = await db.select().from(settings);
    const settingsMap: Record<string, string> = {};
    for (const s of allSettings) settingsMap[s.key] = s.value;
    const receiverUpiId = settingsMap.upi_id || "set-your-upi@bank";
    const receiverName =
      settingsMap.display_name || "Swalamban Physical Academy";

    const todayStr = new Date().toISOString().split("T")[0];
    const existingPayments = await db.select().from(payments);
    let nextSeq = existingPayments.length + 1;
    const docYear = new Date().getFullYear();

    // 3. Bulk Payment QR Generation
    if (action === "create_bulk") {
      const parsed = CreateBulkPaymentQrSchema.parse(rawBody);
      const createdRecords = [];

      for (const item of parsed.items) {
        const amtCheck = validatePaymentAmount(item.amount);
        if (!amtCheck.valid) continue;

        const stuRows = await db
          .select()
          .from(students)
          .where(eq(students.id, item.studentId));
        if (stuRows.length === 0) continue;
        const stu = stuRows[0];

        const invoiceNo = `INV-${docYear}-${String(nextSeq++).padStart(4, "0")}`;
        const qrRef = generateSignedInvoiceToken(stu.regNo, item.amount);
        const upiUri = generateUPIString({
          upiId: receiverUpiId,
          displayName: receiverName,
          amount: item.amount,
          regNo: stu.regNo,
          purpose: parsed.purpose,
          invoiceNo,
        });

        const isHostel = parsed.purpose.toLowerCase().includes("hostel");
        const [inserted] = await db
          .insert(payments)
          .values({
            studentId: stu.id,
            invoiceNo,
            amount: item.amount,
            purpose: parsed.purpose,
            period: parsed.period,
            libraryComponent: isHostel ? 0 : item.amount,
            hostelComponent: isHostel ? item.amount : 0,
            billingCycle: `${parsed.purpose} (${parsed.period})`,
            mode: "UPI QR",
            status: "Pending",
            utr: null,
            qrRef,
            qrPayload: upiUri,
            paidAt: null,
            dueDate: parsed.dueDate || todayStr,
            receiptNo: invoiceNo,
            markedBy: actor.name,
            notes: `Bulk generated UPI QR for ${parsed.period}`,
          })
          .returning();

        createdRecords.push({
          payment: inserted,
          student: stu,
          upiUri,
        });
      }

      await db.insert(paymentLogs).values({
        paymentId: createdRecords[0]?.payment.id || null,
        action: "BULK_QR_GENERATED",
        byUser: actor.name,
        ip,
        details: `Generated ${createdRecords.length} Bulk UPI Payment QRs for ${parsed.purpose} (${parsed.period})`,
      });

      await db.insert(auditLog).values({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "BULK_QR_GENERATED",
        entityType: "payments",
        entityId: `BULK_${createdRecords.length}`,
        beforeState: null,
        afterState: JSON.stringify({
          count: createdRecords.length,
          purpose: parsed.purpose,
          period: parsed.period,
        }),
        ip,
        userAgent,
      });

      return NextResponse.json({
        created: createdRecords,
        count: createdRecords.length,
        upiId: receiverUpiId,
        displayName: receiverName,
      });
    }

    // 4. Single Student Payment QR Generation
    const parsedSingle = CreateSinglePaymentQrSchema.parse({
      ...rawBody,
      action: "create_single",
    });

    const stuRows = await db
      .select()
      .from(students)
      .where(eq(students.id, parsedSingle.studentId));

    if (stuRows.length === 0) {
      return NextResponse.json(
        { error: "Student not found." },
        { status: 404 }
      );
    }

    const student = stuRows[0];
    const invoiceNo = `INV-${docYear}-${String(nextSeq).padStart(4, "0")}`;
    const qrRef = generateSignedInvoiceToken(
      student.regNo,
      parsedSingle.amount
    );
    const upiUri = generateUPIString({
      upiId: receiverUpiId,
      displayName: receiverName,
      amount: parsedSingle.amount,
      regNo: student.regNo,
      purpose: parsedSingle.purpose,
      invoiceNo,
    });

    const isHostel = parsedSingle.purpose.toLowerCase().includes("hostel");
    const [createdPayment] = await db
      .insert(payments)
      .values({
        studentId: student.id,
        invoiceNo,
        amount: parsedSingle.amount,
        purpose: parsedSingle.purpose,
        period: parsedSingle.period,
        libraryComponent: isHostel ? 0 : parsedSingle.amount,
        hostelComponent: isHostel ? parsedSingle.amount : 0,
        billingCycle: `${parsedSingle.purpose} (${parsedSingle.period})`,
        mode: "UPI QR",
        status: "Pending",
        utr: null,
        qrRef,
        qrPayload: upiUri,
        paidAt: null,
        dueDate: parsedSingle.dueDate || todayStr,
        receiptNo: invoiceNo,
        markedBy: actor.name,
        notes:
          parsedSingle.notes ||
          `Payment QR generated for ${parsedSingle.purpose} (${parsedSingle.period})`,
      })
      .returning();

    await db.insert(paymentLogs).values({
      paymentId: createdPayment.id,
      action: "QR_GENERATED",
      byUser: actor.name,
      ip,
      details: `Generated UPI QR ${invoiceNo} (₹${parsedSingle.amount.toLocaleString(
        "en-IN"
      )}) for ${student.name} (${student.regNo}) — ${parsedSingle.purpose}`,
    });

    await db.insert(auditLog).values({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "CREATE_PAYMENT_QR",
      entityType: "payments",
      entityId: String(createdPayment.id),
      beforeState: null,
      afterState: JSON.stringify({
        invoiceNo,
        studentId: student.id,
        amount: parsedSingle.amount,
        purpose: parsedSingle.purpose,
      }),
      ip,
      userAgent,
    });

    await db.insert(notifications).values({
      studentId: student.id,
      title: `New Payment QR Invoice — ${invoiceNo}`,
      message: `Dear ${
        student.name
      }, a UPI payment QR for ₹${parsedSingle.amount.toLocaleString(
        "en-IN"
      )} (${parsedSingle.purpose} • ${
        parsedSingle.period
      }) has been generated. Open "My Fees" to scan & pay.`,
      type: "FEE_DUE",
      read: false,
    });

    return NextResponse.json({
      payment: createdPayment,
      student,
      upiUri,
      upiId: receiverUpiId,
      displayName: receiverName,
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || "Invalid payment QR request." },
        { status: 400 }
      );
    }
    logSafeError("POST /api/payment/create", error);
    return NextResponse.json(
      { error: "Failed to generate payment QR invoice." },
      { status: 500 }
    );
  }
}
