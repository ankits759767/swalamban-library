"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  X,
  ShieldCheck,
  CreditCard,
  Hash,
  FileText,
} from "lucide-react";
import {
  AppStateData,
  PaymentItem,
  UserRole,
} from "@/types/crystal";
import { generateAndDownloadPaymentReceiptPDF } from "./ReceiptPDF";
import { apiFetch } from "@/lib/apiClient";

interface Props {
  payment: PaymentItem | null;
  onClose: () => void;
  data: AppStateData;
  role: UserRole;
  byUser: string;
  onRefresh: () => Promise<void>;
  onSuccessOpenReceipt: (updatedPayment: PaymentItem) => void;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

export default function MarkPaidModal({
  payment,
  onClose,
  data,
  role,
  byUser,
  onRefresh,
  onSuccessOpenReceipt,
  notify,
}: Props) {
  const [mode, setMode] = useState<"UPI" | "Cash" | "Card" | "Bank">("UPI");
  const [utr, setUtr] = useState<string>("");
  const [notes, setNotes] = useState<string>(
    "Verified incoming credit in library UPI bank account"
  );
  const [autoDownloadPdf, setAutoDownloadPdf] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  if (!payment) return null;

  const student =
    data.students.find((s) => s.id === payment.studentId) || data.students[0];
  const seat = data.seats.find((se) => se.id === student?.seatId);
  const shift = data.shifts.find((sh) => sh.id === student?.shiftId);

  const handleConfirmPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const res = await apiFetch("/api/payment/mark-paid", {
        method: "POST",
        body: JSON.stringify({
          paymentId: payment.id,
          action: "mark_paid",
          mode,
          utr:
            utr.trim() ||
            `4109${Math.floor(10000000 + Math.random() * 90000000)}`,
          notes,
          byUser,
          role,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error || "Could not mark payment as paid", "error");
        return;
      }

      const settled: PaymentItem = json.payment;
      await onRefresh();

      if (autoDownloadPdf && student) {
        await generateAndDownloadPaymentReceiptPDF({
          payment: settled,
          student,
          seatNumber: seat?.seatNumber || "A1",
          shiftName: shift?.name || "Full Day",
          settings: data.paymentSettings,
        });
      }

      notify(
        `Payment marked as paid ✓ Receipt ${settled.receiptNo} generated!`,
        "success"
      );
      onClose();
      onSuccessOpenReceipt(settled);
    } catch {
      notify("Network error verifying payment.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.94, opacity: 0 }}
        className="crystal-glass-elevated rounded-3xl p-6 sm:p-8 max-w-md w-full border-2 border-[#00838F]/40 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" /> ADMIN PAYMENT VERIFICATION
            </span>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
              Mark Invoice as PAID
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-200/70 dark:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Invoice Summary Pill */}
        <div className="p-4 rounded-2xl bg-cyan-50/80 dark:bg-slate-800/80 border border-cyan-500/25 mb-5 flex items-center justify-between">
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {student?.name} ({student?.regNo})
            </div>
            <div className="text-xs text-slate-500">
              {payment.invoiceNo || payment.receiptNo} •{" "}
              {payment.purpose || "Library Fee"}
            </div>
          </div>
          <div className="text-2xl font-extrabold font-mono-code text-[#00695C] dark:text-cyan-300">
            ₹{payment.amount.toLocaleString("en-IN")}
          </div>
        </div>

        <form onSubmit={handleConfirmPaid} className="space-y-4">
          {/* Payment Mode */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-[#00838F]" /> Payment Mode
              *
            </label>
            <div className="grid grid-cols-4 gap-2">
              {(["UPI", "Cash", "Card", "Bank"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                    mode === m
                      ? "crystal-hero-gradient text-white border-transparent shadow"
                      : "bg-white/80 dark:bg-slate-800 border-cyan-500/20"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* UTR / Reference Number */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <Hash className="w-3.5 h-3.5 text-[#00838F]" /> UTR / Reference
                Number (Optional)
              </label>
              <button
                type="button"
                onClick={() =>
                  setUtr(
                    `4112${Math.floor(10000000 + Math.random() * 90000000)}`
                  )
                }
                className="text-[11px] font-bold text-[#00838F] hover:underline"
              >
                Auto-fill Sample UTR
              </button>
            </div>
            <input
              type="text"
              value={utr}
              onChange={(e) => setUtr(e.target.value)}
              placeholder="e.g., 408911209841 (12-digit UPI UTR)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm font-mono-code"
            />
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5 flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-[#00838F]" /> Verification
              Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Verified in GPay Business / ICICI UPI"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-xs"
            />
          </div>

          {/* Auto PDF Checkbox */}
          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 cursor-pointer text-xs font-semibold text-emerald-900 dark:text-emerald-200">
            <input
              type="checkbox"
              checked={autoDownloadPdf}
              onChange={(e) => setAutoDownloadPdf(e.target.checked)}
              className="rounded text-emerald-600 focus:ring-emerald-500"
            />
            Auto-generate & download Official PDF Receipt (RCPT-2025-XXXX)
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="water-ripple-btn bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-lg transition disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? "Verifying..." : "Confirm & Issue Receipt"}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
