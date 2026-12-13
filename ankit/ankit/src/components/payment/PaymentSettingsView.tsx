"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Settings,
  QrCode,
  Building2,
  Palette,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  KeyRound,
  Save,
  ExternalLink,
  Copy,
  History,
} from "lucide-react";
import {
  AppStateData,
  PaymentSettingsMap,
  UserRole,
} from "@/types/crystal";
import {
  generateUPIString,
  generateStyledQrWithLogo,
} from "@/lib/upi/generateUPIString";
import { validateUpiId } from "@/lib/upi/validate";
import { apiFetch } from "@/lib/apiClient";
import PaymentQrSection from "@/components/payment/PaymentQrSection";

interface Props {
  data: AppStateData;
  role: UserRole;
  byUser: string;
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

const COLOR_PRESETS = [
  { name: "Deep Crystal Aqua", hex: "#00838F" },
  { name: "Sanctuary Teal", hex: "#00695C" },
  { name: "Abyssal Slate", hex: "#0F172A" },
  { name: "Royal Indigo", hex: "#1E3A8A" },
  { name: "Emerald Forest", hex: "#065F46" },
];

export default function PaymentSettingsView({
  data,
  role,
  byUser,
  onRefresh,
  notify,
}: Props) {
  const [form, setForm] = useState<PaymentSettingsMap>(data.paymentSettings);
  const canEdit = role === "SUPER_ADMIN"; // enforced by the API as well
  const [tab, setTab] = useState<"merchant" | "qr">("merchant");
  const [saving, setSaving] = useState<boolean>(false);
  const [showTestQr, setShowTestQr] = useState<boolean>(false);
  const [testQrImg, setTestQrImg] = useState<string>("");
  const [loadingTestQr, setLoadingTestQr] = useState<boolean>(false);

  useEffect(() => {
    setForm(data.paymentSettings);
  }, [data.paymentSettings]);

  const testUpiUri = generateUPIString({
    upiId: form.upi_id || "crystaldesk.sanctuary@icici",
    displayName: form.display_name || "CrystalDesk Study Sanctuary",
    amount: 1,
    regNo: "TEST-UPI",
    purpose: "Verify_Merchant_Account",
    invoiceNo: "TEST-RS1",
  });

  const handleTriggerTestQr = async () => {
    const check = validateUpiId(form.upi_id);
    if (!check.valid) {
      notify(check.error || "Invalid UPI ID", "error");
      return;
    }
    setShowTestQr(true);
    setLoadingTestQr(true);
    const img = await generateStyledQrWithLogo({
      payload: testUpiUri,
      qrColor: form.qr_color || "#00838F",
      centerLabel: form.qr_logo_url || "CD",
    });
    setTestQrImg(img);
    setLoadingTestQr(false);
    notify(
      `₹1.00 Test QR generated for ${form.upi_id} ✓ Scan with any UPI app!`,
      "success"
    );
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateUpiId(form.upi_id);
    if (!check.valid) {
      notify(check.error || "Invalid UPI ID", "error");
      return;
    }

    try {
      setSaving(true);
      const res = await apiFetch("/api/payment/create", {
        method: "POST",
        body: JSON.stringify({
          action: "save_settings",
          settings: form,
          byUser,
          role,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error || "Failed to save settings", "error");
        return;
      }
      await onRefresh();
      notify("Payment Receive QR Settings saved to database ✓", "success");
    } catch {
      notify("Network error saving payment settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  const tabs = (
    <div className="flex gap-2" role="tablist">
      {(
        [
          ["merchant", "Merchant Settings"],
          ["qr", "Payment QR Codes"],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={tab === id}
          onClick={() => setTab(id)}
          className={`px-4 py-2 rounded-xl text-xs font-bold ${
            tab === id ? "crystal-hero-gradient text-white" : "crystal-glass"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (tab === "qr") {
    return (
      <div className="space-y-6">
        {tabs}
        <PaymentQrSection role={role} onRefresh={onRefresh} notify={notify} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {tabs}
      {!canEdit && (
        <p className="text-xs font-bold text-amber-700">Read-only: only SUPER_ADMIN can save changes.</p>
      )}
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-[#00838F] dark:text-cyan-300 flex items-center gap-1.5">
            <Settings className="w-3.5 h-3.5" /> DIRECT MERCHANT UPI CONFIGURATION
          </span>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
            Payment Receive QR Settings & ₹1 Test Terminal
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Configure the UPI ID where student fee payments are deposited directly with zero middleman commission.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleTriggerTestQr}
            className="px-4 py-2.5 rounded-xl crystal-glass text-xs font-bold text-[#00838F] dark:text-cyan-300 hover:bg-white transition flex items-center gap-1.5"
          >
            <QrCode className="w-4 h-4" /> Test QR (₹1.00 Live Check)
          </button>
          <button
            type="button"
            disabled={saving || !canEdit}
            onClick={handleSaveSettings}
            className="water-ripple-btn crystal-hero-gradient text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-lg disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 7 Columns: Settings Form */}
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-7 space-y-6"
        >
          <fieldset disabled={!canEdit} className="space-y-6">
          {/* Card 1: Primary UPI Receiver Setup */}
          <div className="crystal-glass-elevated rounded-3xl p-6 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-cyan-500/20">
              <div className="w-9 h-9 rounded-xl crystal-hero-gradient text-white flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  1. Primary UPI Receiver Account
                </h3>
                <p className="text-xs text-slate-500">
                  All student QR scans will pre-fill this UPI ID and Business Name.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Admin / Library UPI ID (VPA) *
                </label>
                <input
                  type="text"
                  required
                  value={form.upi_id}
                  onChange={(e) =>
                    setForm({ ...form, upi_id: e.target.value })
                  }
                  placeholder="e.g., library@ybl or 9876543210@paytm"
                  className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/35 text-sm font-mono-code font-bold text-[#00838F] dark:text-cyan-300"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Supports GPay, PhonePe, Paytm, BHIM, ICICI, SBI, HDFC handles
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Display Name (On Student UPI Screen) *
                </label>
                <input
                  type="text"
                  required
                  value={form.display_name}
                  onChange={(e) =>
                    setForm({ ...form, display_name: e.target.value })
                  }
                  placeholder="e.g., CrystalDesk Study Sanctuary"
                  className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/35 text-sm font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Bank Account Name (For Records & Receipts)
                </label>
                <input
                  type="text"
                  value={form.bank_account_name}
                  onChange={(e) =>
                    setForm({ ...form, bank_account_name: e.target.value })
                  }
                  placeholder="e.g., CrystalDesk Education Pvt Ltd"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/25 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Bank IFSC Code (Optional)
                </label>
                <input
                  type="text"
                  value={form.bank_ifsc}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      bank_ifsc: e.target.value.toUpperCase(),
                    })
                  }
                  placeholder="e.g., ICIC0000182"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/25 text-xs font-mono-code uppercase"
                />
              </div>
            </div>
          </div>

          {/* Card 2: QR Styling & Branding */}
          <div className="crystal-glass-elevated rounded-3xl p-6 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-cyan-500/20">
              <div className="w-9 h-9 rounded-xl bg-[#00695C] text-white flex items-center justify-center">
                <Palette className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  2. Custom QR Styling & Center Emblem
                </h3>
                <p className="text-xs text-slate-500">
                  Customize the QR matrix color and center monogram badge.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                  QR Matrix Theme Color
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setForm({ ...form, qr_color: c.hex })}
                      title={c.name}
                      className={`w-8 h-8 rounded-xl border-2 transition ${
                        form.qr_color === c.hex
                          ? "border-slate-900 dark:border-white scale-110 shadow-md"
                          : "border-transparent opacity-75 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={form.qr_color || "#00838F"}
                    onChange={(e) =>
                      setForm({ ...form, qr_color: e.target.value })
                    }
                    className="w-8 h-8 rounded-lg cursor-pointer border-0 bg-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  QR Center Logo Monogram (2-3 Chars)
                </label>
                <input
                  type="text"
                  maxLength={3}
                  value={form.qr_logo_url}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      qr_logo_url: e.target.value.toUpperCase(),
                    })
                  }
                  placeholder="CD"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm font-mono-code font-bold uppercase"
                />
              </div>
            </div>
          </div>

          {/* Card 3: Optional Razorpay Dynamic Webhook Placeholder */}
          <div className="crystal-glass rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-cyan-500/20">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-[#00838F]" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    3. Optional: Razorpay Dynamic QR API Keys (Placeholder)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Direct UPI QR works out-of-the-box for free. Add Razorpay keys only if you want webhook auto-reconciliation.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-[#00695C] dark:text-cyan-300 text-[10px] font-bold">
                Optional Hook
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Razorpay Key ID
                </label>
                <input
                  type="text"
                  value={form.razorpay_key_id}
                  onChange={(e) =>
                    setForm({ ...form, razorpay_key_id: e.target.value })
                  }
                  placeholder="rzp_live_XXXXXXXXXXXX"
                  className="w-full px-3.5 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-cyan-500/25 text-xs font-mono-code"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Razorpay Key Secret
                </label>
                <input
                  type="password"
                  value={form.razorpay_key_secret}
                  onChange={(e) =>
                    setForm({ ...form, razorpay_key_secret: e.target.value })
                  }
                  placeholder="••••••••••••••••"
                  className="w-full px-3.5 py-2 rounded-xl bg-white/80 dark:bg-slate-900 border border-cyan-500/25 text-xs font-mono-code"
                />
              </div>
            </div>
          </div>
          </fieldset>
        </form>

        {/* Right 5 Columns: Live ₹1 Test QR Terminal + Audit Trail */}
        <div className="lg:col-span-5 space-y-6">
          <div className="crystal-glass-elevated rounded-3xl p-6 text-center border-2 border-[#00838F]/35">
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-xs font-bold mb-2">
              <ShieldCheck className="w-3.5 h-3.5" /> LIVE MERCHANT UPI VERIFIER
            </span>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Test Your UPI QR (₹1.00)
            </h3>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Click &quot;Generate ₹1 Test QR&quot; and scan with PhonePe, GPay, or Paytm to verify that your payee name and UPI ID open accurately.
            </p>

            {showTestQr ? (
              <div className="space-y-4">
                <div className="text-3xl font-extrabold font-mono-code text-[#00695C] dark:text-cyan-300">
                  ₹1.00
                </div>
                <div className="w-[260px] h-[260px] mx-auto rounded-2xl p-2 bg-white border-2 border-[#00838F]/40 shadow-inner flex items-center justify-center">
                  {loadingTestQr ? (
                    <div className="text-xs font-bold text-[#00838F] animate-pulse">
                      Rendering ₹1 Test QR...
                    </div>
                  ) : (
                    <img
                      src={testQrImg}
                      alt="₹1 Test UPI QR"
                      className="w-full h-full object-contain rounded-xl"
                    />
                  )}
                </div>
                <div className="text-xs font-bold text-slate-800 dark:text-white">
                  Payee: {form.display_name}
                </div>
                <div className="text-xs font-mono-code text-[#00838F] dark:text-cyan-300">
                  UPI ID: {form.upi_id}
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <a
                    href={testUpiUri}
                    className="px-4 py-2 rounded-xl bg-[#00838F] text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open in UPI App
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(testUpiUri);
                      notify("Copied ₹1 Test UPI String ✓", "info");
                    }}
                    className="px-4 py-2 rounded-xl crystal-glass text-xs font-bold flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy UPI URI
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-10 px-4 rounded-2xl bg-cyan-50/60 dark:bg-slate-900/60 border border-dashed border-cyan-500/35">
                <QrCode className="w-12 h-12 text-[#00838F] mx-auto mb-3 opacity-80" />
                <button
                  type="button"
                  onClick={handleTriggerTestQr}
                  className="water-ripple-btn crystal-hero-gradient text-white px-6 py-3 rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-lg"
                >
                  <Sparkles className="w-4 h-4" /> Generate ₹1.00 Test QR Now
                </button>
              </div>
            )}
          </div>

          {/* Security & Audit Log Feed */}
          <div className="crystal-glass rounded-3xl p-5">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
              <History className="w-4 h-4 text-[#00838F]" /> Payment Security
              Audit Logs ({data.paymentLogs.length})
            </h4>
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {data.paymentLogs.slice(0, 10).map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-white/75 dark:bg-slate-900/75 border border-cyan-500/15 text-xs"
                >
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="font-mono-code font-bold text-[11px] text-[#00838F] dark:text-cyan-300">
                      {log.action}
                    </span>
                    <span className="text-[10px] font-mono-code text-slate-400">
                      IP: {log.ip}
                    </span>
                  </div>
                  <div className="text-slate-700 dark:text-slate-200 font-medium">
                    {log.details}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    By: {log.byUser}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
