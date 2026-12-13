"use client";

import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  QrCode,
  X,
  Sparkles,
  IndianRupee,
  Calendar,
  Tag,
  UserCheck,
  ArrowLeft,
} from "lucide-react";
import {
  AppStateData,
  PaymentItem,
  StudentItem,
  UserRole,
} from "@/types/crystal";
import PaymentQRCard from "./PaymentQRCard";
import { apiFetch } from "@/lib/apiClient";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  data: AppStateData;
  preselectedStudent?: StudentItem | null;
  role: UserRole;
  byUser: string;
  onRefresh: () => Promise<void>;
  onOpenMarkPaidModal: (payment: PaymentItem) => void;
  onOpenReceiptModal: (payment: PaymentItem) => void;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

const PURPOSES = [
  "Library Fee",
  "Admission",
  "Renewal",
  "Hostel Rent",
  "Fine",
  "Other",
];

const PERIODS = [
  "Apr 2025",
  "May 2025",
  "Apr - Jun 2025 (Quarterly)",
  "Apr - Sep 2025 (Half-Yearly)",
  "Mar 2025 (Arrears)",
];

export default function ReceivePaymentModal({
  isOpen,
  onClose,
  data,
  preselectedStudent,
  role,
  byUser,
  onRefresh,
  onOpenMarkPaidModal,
  onOpenReceiptModal,
  notify,
}: Props) {
  const [selectedStudentId, setSelectedStudentId] = useState<number>(
    preselectedStudent?.id || data.students[0]?.id || 1
  );
  const [amount, setAmount] = useState<string>("1950");
  const [purpose, setPurpose] = useState<string>("Library Fee");
  const [period, setPeriod] = useState<string>("Apr 2025");
  const [notes, setNotes] = useState<string>("");
  const [generating, setGenerating] = useState<boolean>(false);
  const [generatedPayment, setGeneratedPayment] = useState<PaymentItem | null>(
    null
  );

  // Sync student selection & default pending fee amount
  useEffect(() => {
    if (preselectedStudent) {
      setSelectedStudentId(preselectedStudent.id);
    }
  }, [preselectedStudent]);

  useEffect(() => {
    const stu = data.students.find((s) => s.id === selectedStudentId);
    if (!stu) return;

    // Check if student has any pending invoice
    const pendingInv = data.payments.find(
      (p) =>
        p.studentId === stu.id &&
        (p.status === "Pending" || p.status === "Overdue")
    );

    if (pendingInv && purpose === "Library Fee") {
      setAmount(String(pendingInv.amount));
      return;
    }

    const shift = data.shifts.find((sh) => sh.id === stu.shiftId);
    const hostelRoom = data.hostelRooms.find((r) => r.id === stu.hostelRoomId);

    if (purpose === "Hostel Rent" && hostelRoom) {
      setAmount(String(hostelRoom.rent));
    } else if (purpose === "Fine") {
      setAmount("250");
    } else if (purpose === "Admission") {
      setAmount(String((shift?.price || 1500) + 500));
    } else {
      setAmount(String(shift?.price || 1500));
    }
  }, [selectedStudentId, purpose, data.students, data.payments, data.shifts, data.hostelRooms]);

  if (!isOpen) return null;

  const currentStudent =
    data.students.find((s) => s.id === selectedStudentId) || data.students[0];

  const handleGenerateQr = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = Number(amount);
    if (!numAmt || numAmt <= 0 || numAmt > 50000) {
      notify(
        "Please enter a valid amount between ₹1 and ₹50,000.",
        "error"
      );
      return;
    }

    try {
      setGenerating(true);
      const res = await apiFetch("/api/payment/create", {
        method: "POST",
        body: JSON.stringify({
          action: "create_single",
          studentId: currentStudent.id,
          amount: numAmt,
          purpose,
          period,
          notes,
          byUser,
          role,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error || "Failed to generate QR", "error");
        return;
      }

      await onRefresh();
      setGeneratedPayment(json.payment);
      notify(
        `QR generated ✓ (${json.payment.invoiceNo} for ₹${numAmt.toLocaleString(
          "en-IN"
        )})`,
        "success"
      );
    } catch {
      notify("Network error generating UPI QR.", "error");
    } finally {
      setGenerating(false);
    }
  };

  // Keep generatedPayment synced with latest status if marked paid
  const livePayment = generatedPayment
    ? data.payments.find((p) => p.id === generatedPayment.id) ||
      generatedPayment
    : null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.94, opacity: 0 }}
        className="crystal-glass-elevated rounded-3xl p-6 sm:p-8 max-w-lg w-full my-auto border-2 border-[#00838F]/35 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#00838F] dark:text-cyan-300">
              <QrCode className="w-3.5 h-3.5" /> DIRECT UPI RECEIVE QR
            </span>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
              {livePayment
                ? `Scan & Pay — ${currentStudent.name}`
                : "Generate Student Payment QR"}
            </h3>
          </div>
          <button
            onClick={() => {
              setGeneratedPayment(null);
              onClose();
            }}
            className="p-2 rounded-xl bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {livePayment ? (
          <div className="space-y-4">
            <PaymentQRCard
              payment={livePayment}
              student={currentStudent}
              settings={data.paymentSettings}
              isAdminOrStaff={role === "SUPER_ADMIN" || role === "CO_ADMIN"}
              onMarkAsPaidClick={(pay) => {
                onOpenMarkPaidModal(pay);
              }}
              onDownloadReceiptClick={(pay) => {
                onOpenReceiptModal(pay);
              }}
              notify={notify}
            />
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setGeneratedPayment(null)}
                className="px-4 py-2 rounded-xl crystal-glass text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Generate Another QR
              </button>
              <button
                type="button"
                onClick={() => {
                  setGeneratedPayment(null);
                  onClose();
                }}
                className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleGenerateQr} className="space-y-4">
            {/* Student Selector (Auto-filled if opened from student card) */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-[#00838F]" /> Scholar Name
                & Registration No *
              </label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(Number(e.target.value))}
                className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm font-bold"
              >
                {data.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.regNo}) — +91 {s.mobile}
                  </option>
                ))}
              </select>
            </div>

            {/* Amount & Purpose */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5 flex items-center gap-1">
                  <IndianRupee className="w-3.5 h-3.5 text-[#00838F]" /> Amount
                  (INR) *
                </label>
                <input
                  type="number"
                  min={1}
                  max={50000}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-base font-mono-code font-bold text-[#00695C] dark:text-cyan-300"
                />
                <span className="text-[10px] text-slate-500">
                  Max ₹50,000 per UPI QR invoice
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5 flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5 text-[#00838F]" /> Payment Purpose
                  *
                </label>
                <select
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm font-semibold"
                >
                  {PURPOSES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Month / Period Selector */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#00838F]" /> Billing Month
                / Period *
              </label>
              <div className="grid grid-cols-2 gap-2 mb-2">
                {PERIODS.slice(0, 4).map((per) => (
                  <button
                    key={per}
                    type="button"
                    onClick={() => setPeriod(per)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border text-left truncate transition ${
                      period === per
                        ? "bg-[#00838F] text-white border-transparent shadow-sm"
                        : "bg-white/80 dark:bg-slate-800 border-cyan-500/20"
                    }`}
                  >
                    {per}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                placeholder="Or type custom period (e.g., May 2025)"
                className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-xs"
              />
            </div>

            {/* Receiver UPI Summary Box */}
            <div className="p-3.5 rounded-2xl bg-cyan-50/80 dark:bg-slate-800/80 border border-cyan-500/25 text-xs flex items-center justify-between">
              <div>
                <span className="text-slate-500 block">
                  Direct UPI Credit To:
                </span>
                <span className="font-mono-code font-bold text-[#00838F] dark:text-cyan-300">
                  {data.paymentSettings.upi_id}
                </span>
              </div>
              <div className="text-right">
                <span className="text-slate-500 block">Payee Name:</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {data.paymentSettings.display_name}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={generating}
                className="water-ripple-btn crystal-hero-gradient text-white px-6 py-3 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 shadow-xl disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                {generating
                  ? "Generating UPI QR..."
                  : `Generate ₹${Number(amount || 0).toLocaleString(
                      "en-IN"
                    )} UPI QR`}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
