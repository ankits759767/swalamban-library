"use client";

import React, { useState } from "react";
import { apiFetch } from "@/lib/apiClient";
import { usePaymentQr, useQrImage } from "@/components/payment/usePaymentQr";
import { PaymentQrSchema } from "@/lib/validation/schemas";
import type { PaymentQrSettings, UserRole } from "@/types/crystal";

interface Props {
  role: UserRole;
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

const EMPTY: PaymentQrSettings = { upiId: "", phonepeNumber: "", paytmNumber: "", qrImage: "" };
const FIELDS = [
  ["upiId", "UPI ID *", "name@bank"],
  ["phonepeNumber", "PhonePe number", "10-digit mobile"],
  ["paytmNumber", "Paytm number", "10-digit mobile"],
] as const;

export default function PaymentQrSection({ role, onRefresh, notify }: Props) {
  const canEdit = role === "SUPER_ADMIN"; // the server enforces this too
  const { qr, displayName, reload } = usePaymentQr();
  const [draft, setDraft] = useState<PaymentQrSettings | null>(null);
  const form = draft ?? qr ?? EMPTY; // unsaved edits win over saved values
  const [saving, setSaving] = useState(false);
  const image = useQrImage(form.upiId, displayName, form.qrImage);

  const upload = (file: File | undefined) => {
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 300_000) {
      notify("Choose a PNG or JPEG under 300 KB.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setDraft({ ...form, qrImage: String(reader.result) });
    reader.readAsDataURL(file);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = PaymentQrSchema.safeParse(form);
    if (!parsed.success) {
      notify(parsed.error.issues[0]?.message ?? "Invalid input.", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch("/api/payment/qr", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(json.error || "Save failed.", "error");
        return;
      }
      await Promise.all([reload(), onRefresh()]);
      setDraft(null);
      notify("Payment QR saved.", "success");
    } catch {
      notify("Network error while saving.", "error");
    } finally {
      setSaving(false);
    }
  };

  const input =
    "w-full mt-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm disabled:opacity-60";

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <form onSubmit={save} className="crystal-glass-elevated rounded-3xl p-6 space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">Payment QR Codes</h3>
        {!canEdit && <p className="text-xs text-slate-500">Read-only. Only SUPER_ADMIN can change these.</p>}
        <fieldset disabled={!canEdit || saving} className="space-y-3">
          {FIELDS.map(([key, label, placeholder]) => (
            <label key={key} className="block text-xs font-bold">
              {label}
              <input
                className={input}
                required={key === "upiId"}
                placeholder={placeholder}
                value={form[key]}
                onChange={(e) => setDraft({ ...form, [key]: e.target.value })}
              />
            </label>
          ))}
          <label className="block text-xs font-bold">
            Upload your own QR (optional, PNG/JPEG)
            <input
              type="file"
              accept="image/png,image/jpeg"
              className={input}
              onChange={(e) => upload(e.target.files?.[0])}
            />
          </label>
          {form.qrImage && canEdit && (
            <button
              type="button"
              onClick={() => setDraft({ ...form, qrImage: "" })}
              className="text-xs font-bold text-red-600"
            >
              Remove upload and auto-generate from UPI ID
            </button>
          )}
          {canEdit && (
            <button type="submit" className="crystal-hero-gradient text-white px-5 py-2.5 rounded-xl text-xs font-bold">
              {saving ? "Saving..." : "Save Payment QR"}
            </button>
          )}
        </fieldset>
      </form>
      <div className="crystal-glass-elevated rounded-3xl p-6 text-center">
        <div className="text-xs font-bold mb-3">
          Preview ({form.qrImage ? "uploaded image" : "generated from UPI ID"})
        </div>
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="Payment QR preview" className="w-60 h-60 mx-auto rounded-2xl bg-white p-2 object-contain" />
        ) : (
          <div className="text-xs text-slate-500">Enter a UPI ID to see the QR.</div>
        )}
        {form.qrImage && (
          <p className="text-[11px] text-amber-700 mt-3">
            Scan an uploaded image yourself and check the payee. It is not verified against the UPI ID.
          </p>
        )}
      </div>
    </div>
  );
}
