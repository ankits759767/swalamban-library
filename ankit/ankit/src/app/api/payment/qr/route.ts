/**
 * Payment QR settings. Any signed-in user may read them (to pay);
 * only SUPER_ADMIN may write. CO_ADMIN therefore has read-only access.
 */
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import { db, pool } from "@/db";
import { auditLog, paymentSettings, settings } from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { ALL_ROLES, requireRole } from "@/lib/auth/rbac";
import { validateCsrfRequest } from "@/lib/auth/csrf";
import { PaymentQrSchema } from "@/lib/validation/schemas";
import { logSafeError } from "@/lib/logger";
import type { PaymentQrSettings } from "@/types/crystal";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await ensureDatabaseSeeded();
    const auth = await requireRole(req, ALL_ROLES);
    if (!auth.authorized) return auth.response;

    const [row] = await db.select().from(paymentSettings).where(eq(paymentSettings.id, 1));
    const [name] = await db.select().from(settings).where(eq(settings.key, "display_name"));
    const qr: PaymentQrSettings | null = row
      ? {
          upiId: row.upiId,
          phonepeNumber: row.phonepeNumber,
          paytmNumber: row.paytmNumber,
          qrImage: row.qrImage,
        }
      : null;
    return NextResponse.json({ qr, displayName: name?.value ?? "Library" });
  } catch (error) {
    logSafeError("GET /api/payment/qr", error);
    return NextResponse.json({ error: "Could not load payment QR." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const csrf = validateCsrfRequest(req);
    if (!csrf.valid && csrf.response) return csrf.response;
    await ensureDatabaseSeeded();

    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if (!auth.authorized) return auth.response;
    const { user: actor, ip, userAgent } = auth.context;

    const input = PaymentQrSchema.parse(await req.json());
    const [before] = await db.select().from(paymentSettings).where(eq(paymentSettings.id, 1));
    const values = { ...input, updatedBy: actor.id, updatedAt: new Date() };

    await db
      .insert(paymentSettings)
      .values({ id: 1, ...values })
      .onConflictDoUpdate({ target: paymentSettings.id, set: values });
    // Fee QRs and receipts read `settings.upi_id`: keep it identical.
    await pool.query(
      `INSERT INTO settings (key, value, updated_at) VALUES ('upi_id', $1, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [input.upiId]
    );
    await db.insert(auditLog).values({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "UPDATE_PAYMENT_QR",
      entityType: "payment_settings",
      entityId: "1",
      beforeState: before ? JSON.stringify({ upiId: before.upiId }) : null,
      afterState: JSON.stringify({ upiId: input.upiId }),
      ip,
      userAgent,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Invalid input." }, { status: 400 });
    }
    logSafeError("POST /api/payment/qr", error);
    return NextResponse.json({ error: "Could not save payment QR." }, { status: 500 });
  }
}
