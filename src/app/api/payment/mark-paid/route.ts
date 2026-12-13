import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import { db } from "@/db";
import { auditLog, notifications, paymentLogs, payments } from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { MarkPaidSchema } from "@/lib/validation/schemas";
import { requireRole } from "@/lib/auth/rbac";
import { validateCsrfRequest } from "@/lib/auth/csrf";
import { PaymentError, settlePayment } from "@/lib/payment-service";

export async function POST(req: NextRequest) {
  try {
    const csrf = validateCsrfRequest(req);
    if (!csrf.valid && csrf.response) return csrf.response;
    await ensureDatabaseSeeded();
    const input = MarkPaidSchema.parse(await req.json());
    const auth = await requireRole(req, input.action === "refund" ? ["SUPER_ADMIN"] : ["SUPER_ADMIN", "CO_ADMIN"]);
    if (!auth.authorized) return auth.response;
    const { user: actor, ip, userAgent } = auth.context;
    if (input.action === "refund") {
      if (!input.notes?.trim()) return NextResponse.json({ error: "Enter the actual refund reference and reason. This records a manual refund; it does not transfer money." }, { status: 400 });
      const payment = await db.transaction(async (tx) => {
        const [inv] = await tx.select().from(payments).where(eq(payments.id, input.paymentId)).for("update");
        if (!inv) throw new PaymentError("Payment invoice not found.", 404);
        if (inv.status !== "Paid") throw new PaymentError("Only a paid invoice can be marked refunded.", 409);
        const [updated] = await tx.update(payments).set({ status: "Refunded", notes: `${inv.notes || ""} | Manual refund: ${input.notes}`, markedBy: actor.name }).where(eq(payments.id, inv.id)).returning();
        await tx.insert(paymentLogs).values({ paymentId: inv.id, action: "REFUND_RECORDED", byUser: actor.name, ip, details: input.notes });
        await tx.insert(auditLog).values({ actorId: actor.id, actorEmail: actor.email, actorRole: actor.role, action: "MANUAL_REFUND_RECORDED", entityType: "payments", entityId: String(inv.id), beforeState: JSON.stringify({ status: inv.status }), afterState: JSON.stringify({ status: "Refunded", notes: input.notes }), ip, userAgent });
        await tx.insert(notifications).values({ studentId: inv.studentId, title: "Manual refund recorded", message: `Staff recorded a refund for ${inv.receiptNo}. Contact reception for the bank reference.`, type: "FEE_DUE" });
        return updated;
      });
      return NextResponse.json({ payment, message: "Manual refund recorded. No money was transferred by this application." });
    }
    const result = await settlePayment({ paymentId: input.paymentId, actor, mode: input.mode, utr: input.utr, notes: input.notes, ip, userAgent });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ZodError) return NextResponse.json({ error: error.issues[0]?.message || "Invalid input." }, { status: 400 });
    if (error instanceof PaymentError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof Error && /UTR|reference/i.test(error.message)) return NextResponse.json({ error: error.message }, { status: 400 });
    if (error && typeof error === "object" && "cause" in error && (error.cause as { code?: string })?.code === "23505") return NextResponse.json({ error: "This transaction reference is already recorded." }, { status: 409 });
    console.error("Settlement failed", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Could not settle payment. Please retry." }, { status: 500 });
  }
}
