import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import { db } from "@/db";
import { auditLog, notifications, paymentLogs, payments, paymentSettings, settings, students } from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { CreateBulkPaymentQrSchema, CreateSinglePaymentQrSchema, SavePaymentSettingsSchema, StudentClaimPaidSchema } from "@/lib/validation/schemas";
import { validateCsrfRequest } from "@/lib/auth/csrf";
import { requireRole } from "@/lib/auth/rbac";
import { generateSignedInvoiceToken, generateUPIString } from "@/lib/upi/generateUPIString";
import { validateUpiId } from "@/lib/upi/validate";

export async function POST(req: NextRequest) {
  try {
    const csrf = validateCsrfRequest(req);
    if (!csrf.valid && csrf.response) return csrf.response;
    await ensureDatabaseSeeded();
    const raw = await req.json() as Record<string, unknown>;
    const action = String(raw.action || "create_single");
    if (action === "save_settings") {
      const auth = await requireRole(req, ["SUPER_ADMIN"]);
      if (!auth.authorized) return auth.response;
      const input = SavePaymentSettingsSchema.parse(raw);
      const check = validateUpiId(input.settings.upi_id);
      if (!check.valid) return NextResponse.json({ error: check.error }, { status: 400 });
      await db.transaction(async (tx) => {
        for (const [key, value] of Object.entries(input.settings)) {
          if (key === "razorpay_key_secret" || key === "razorpay_key_id") continue;
          await tx.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
        }
        await tx.insert(paymentSettings).values({ id: 1, upiId: input.settings.upi_id }).onConflictDoUpdate({ target: paymentSettings.id, set: { upiId: input.settings.upi_id, updatedAt: new Date() } });
        await tx.insert(auditLog).values({ actorId: auth.context.user.id, actorEmail: auth.context.user.email, actorRole: auth.context.user.role, action: "UPDATE_PAYMENT_SETTINGS", entityType: "settings", entityId: "upi_id", afterState: JSON.stringify({ upi_id: input.settings.upi_id, display_name: input.settings.display_name }), ip: auth.context.ip, userAgent: auth.context.userAgent });
      });
      return NextResponse.json({ ok: true, message: "Payment settings saved. UPI payments require manual staff verification." });
    }
    if (action === "student_claimed_paid") {
      const auth = await requireRole(req, ["SUPER_ADMIN", "CO_ADMIN", "STUDENT"]);
      if (!auth.authorized) return auth.response;
      const input = StudentClaimPaidSchema.parse(raw);
      const [invoice] = await db.select().from(payments).where(eq(payments.id, input.paymentId));
      if (!invoice || (auth.context.user.role === "STUDENT" && invoice.studentId !== auth.context.user.studentId)) return NextResponse.json({ error: "Not authorized for this invoice." }, { status: 403 });
      await db.transaction(async (tx) => {
        await tx.insert(paymentLogs).values({ paymentId: input.paymentId, action: "STUDENT_CLAIMED_PAID", byUser: auth.context.user.name, ip: auth.context.ip, details: `Claimed ${input.invoiceNo}; reference: ${input.utrHint || "not supplied"}` });
        await tx.insert(notifications).values({ studentId: null, title: `Payment verification requested — ${input.invoiceNo}`, message: `${auth.context.user.name} requested manual UPI verification. Reference: ${input.utrHint || "not supplied"}.`, type: "FEE_DUE" });
      });
      return NextResponse.json({ ok: true, message: "Staff notified. Payment remains pending until manually verified." });
    }
    const auth = await requireRole(req, ["SUPER_ADMIN", "CO_ADMIN"]);
    if (!auth.authorized) return auth.response;
    const rows = await db.select().from(settings);
    const map = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    const upiId = map.upi_id || "set-your-upi@bank";
    const displayName = map.display_name || "Swalamban Physical Academy";
    if (upiId === "set-your-upi@bank") return NextResponse.json({ error: "Configure the academy's real UPI ID in Payment Settings first." }, { status: 409 });
    const items = action === "create_bulk" ? CreateBulkPaymentQrSchema.parse(raw) : { ...CreateSinglePaymentQrSchema.parse(raw), items: [{ studentId: Number(raw.studentId), amount: Number(raw.amount) }] };
    const created = [];
    for (const item of items.items) {
      const [student] = await db.select().from(students).where(eq(students.id, item.studentId));
      if (!student) continue;
      const result = await db.transaction(async (tx) => {
        const [payment] = await tx.insert(payments).values({ studentId: student.id, invoiceNo: `TEMP-${crypto.randomUUID()}`, receiptNo: `TEMP-${crypto.randomUUID()}`, amount: item.amount, purpose: items.purpose, period: items.period, libraryComponent: items.purpose.toLowerCase().includes("hostel") ? 0 : item.amount, hostelComponent: items.purpose.toLowerCase().includes("hostel") ? item.amount : 0, billingCycle: `${items.purpose} (${items.period})`, mode: "UPI QR", status: "Pending", qrRef: generateSignedInvoiceToken(student.regNo, item.amount), dueDate: items.dueDate || new Date().toISOString().split("T")[0], markedBy: auth.context.user.name, notes: "notes" in items ? items.notes : "Bulk QR invoice" }).returning();
        const invoiceNo = `INV-${new Date().getFullYear()}-${String(payment.id).padStart(6, "0")}`;
        const upiUri = generateUPIString({ upiId, displayName, amount: item.amount, regNo: student.regNo, purpose: items.purpose, invoiceNo });
        const [updated] = await tx.update(payments).set({ invoiceNo, receiptNo: invoiceNo, qrPayload: upiUri }).where(eq(payments.id, payment.id)).returning();
        await tx.insert(paymentLogs).values({ paymentId: payment.id, action: "QR_GENERATED", byUser: auth.context.user.name, ip: auth.context.ip, details: `Generated ${invoiceNo}` });
        await tx.insert(auditLog).values({ actorId: auth.context.user.id, actorEmail: auth.context.user.email, actorRole: auth.context.user.role, action: "CREATE_PAYMENT_QR", entityType: "payments", entityId: String(payment.id), afterState: JSON.stringify({ invoiceNo, amount: item.amount }), ip: auth.context.ip, userAgent: auth.context.userAgent });
        return { payment: updated, student, upiUri };
      });
      created.push(result);
    }
    if (!created.length) return NextResponse.json({ error: "No valid students found." }, { status: 400 });
    return NextResponse.json(action === "create_bulk" ? { created, count: created.length, upiId, displayName } : { ...created[0], upiId, displayName });
  } catch (error) {
    if (error instanceof ZodError) return NextResponse.json({ error: error.issues[0]?.message || "Invalid input." }, { status: 400 });
    console.error("Payment QR failed", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Could not create payment QR." }, { status: 500 });
  }
}
