"use client";

import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Download,
  Printer,
  Copy,
  ExternalLink,
  Share2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Sparkles,
} from "lucide-react";
import {
  PaymentItem,
  StudentItem,
  PaymentSettingsMap,
} from "@/types/crystal";
import {
  generateUPIString,
  generateStyledQrWithLogo,
} from "@/lib/upi/generateUPIString";

interface Props {
  payment: PaymentItem;
  student: StudentItem;
  settings: PaymentSettingsMap;
  isAdminOrStaff?: boolean;
  onMarkAsPaidClick?: (payment: PaymentItem) => void;
  onDownloadReceiptClick?: (payment: PaymentItem) => void;
  onStudentClaimPaidClick?: (payment: PaymentItem) => void;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

export default function PaymentQRCard({
  payment,
  student,
  settings,
  isAdminOrStaff = true,
  onMarkAsPaidClick,
  onDownloadReceiptClick,
  onStudentClaimPaidClick,
  notify,
}: Props) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [loadingQr, setLoadingQr] = useState<boolean>(true);
  const [claimedPaid, setClaimedPaid] = useState<boolean>(false);

  const isPaid = payment.status === "Paid";
  const isOverdue = payment.status === "Overdue";
  const isRefunded = payment.status === "Refunded";

  const upiUri =
    payment.qrPayload ||
    generateUPIString({
      upiId: settings.upi_id || "crystaldesk.sanctuary@icici",
      displayName: settings.display_name || "CrystalDesk Study Sanctuary",
      amount: payment.amount,
      regNo: student.regNo,
      purpose: payment.purpose || "Library Fee",
      invoiceNo: payment.invoiceNo || payment.receiptNo,
    });

  useEffect(() => {
    let active = true;
    setLoadingQr(true);
    generateStyledQrWithLogo({
      payload: upiUri,
      qrColor: settings.qr_color || "#00838F",
      centerLabel: settings.qr_logo_url || "CD",
    }).then((url) => {
      if (active) {
        setQrDataUrl(url);
        setLoadingQr(false);
      }
    });
    return () => {
      active = false;
    };
  }, [upiUri, settings.qr_color, settings.qr_logo_url]);

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `PaymentQR_${student.regNo}_Rs${payment.amount}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    notify(`Payment QR PNG downloaded for ${student.name} ✓`, "success");
  };

  const handleCopyUpiId = () => {
    navigator.clipboard?.writeText(settings.upi_id);
    notify(`Copied UPI ID: ${settings.upi_id} ✓`, "success");
  };

  const handleWhatsAppShare = () => {
    const cleanPhone = student.mobile.replace(/\D/g, "").slice(-10);
    const msg =
      `Hello *${student.name}* (${student.regNo}),\n\n` +
      `Your fee invoice *${payment.invoiceNo || payment.receiptNo}* for *₹${payment.amount.toLocaleString("en-IN")}* (${
        payment.purpose || "Library Fee"
      } • ${payment.period || payment.billingCycle}) is ready.\n\n` +
      `👉 *Pay directly via UPI ID:* ${settings.upi_id}\n` +
      `👉 *Payee Name:* ${settings.display_name}\n` +
      `👉 *UPI Deep Link:* ${upiUri}\n\n` +
      `Once paid, share your UTR or click "I Have Paid" on your Scholar Portal for instant PDF receipt.`;

    const waUrl = `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(
      msg
    )}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
    notify(`Opened WhatsApp payment request for ${student.name} ✓`, "info");
  };

  return (
    <motion.div
      whileHover={{ y: -2 }}
      className={`crystal-glass-elevated rounded-[22px] p-6 transition relative overflow-hidden ${
        isOverdue
          ? "border-2 border-red-500/70 shadow-lg shadow-red-500/10"
          : isPaid
          ? "border-2 border-emerald-500/40"
          : "border-2 border-[#00838F]/35"
      }`}
    >
      {/* Top Status & Invoice Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="font-mono-code text-xs font-bold text-[#00838F] dark:text-cyan-300">
          {payment.invoiceNo || payment.receiptNo}
        </span>

        {isPaid ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" /> PAID ({payment.receiptNo})
          </span>
        ) : isOverdue ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/15 text-red-700 dark:text-red-300 text-xs font-bold border border-red-500/30">
            <AlertTriangle className="w-3.5 h-3.5" /> Overdue
          </span>
        ) : isRefunded ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-500/15 text-slate-700 dark:text-slate-300 text-xs font-bold">
            ⚪ Refunded
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
            <span className="w-2 h-2 rounded-full bg-amber-500 -ml-3.5" />
            Awaiting payment
          </span>
        )}
      </div>

      {/* Payee Business Name */}
      <div className="text-center mb-2">
        <div className="text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
          DIRECT UPI RECEIVER • {settings.display_name}
        </div>
        {/* Huge Bold Amount */}
        <div className="text-4xl font-extrabold font-mono-code text-slate-900 dark:text-white mt-1 tracking-tight">
          ₹{payment.amount.toLocaleString("en-IN")}
        </div>
        <div className="text-xs font-semibold text-[#00695C] dark:text-teal-300 mt-0.5">
          {payment.purpose || "Library Fee"} •{" "}
          {payment.period || payment.billingCycle}
        </div>
      </div>

      {/* Large Scannable QR Container (min 280px) */}
      <div className="relative mx-auto my-4 w-[284px] h-[284px] rounded-2xl p-2.5 bg-white border-2 border-[#00838F]/50 shadow-inner flex items-center justify-center">
        {loadingQr ? (
          <div className="w-full h-full rounded-xl bg-gradient-to-br from-cyan-100 to-teal-50 animate-pulse flex flex-col items-center justify-center gap-2">
            <Sparkles className="w-8 h-8 text-[#00838F] animate-spin" />
            <span className="text-xs font-bold text-[#00838F]">
              Generating Styled UPI QR...
            </span>
          </div>
        ) : (
          <img
            src={qrDataUrl}
            alt={`UPI QR for ${student.name}`}
            className={`w-[264px] h-[264px] object-contain rounded-xl transition duration-300 ${
              isPaid || isRefunded ? "grayscale opacity-30 blur-[0.5px]" : ""
            }`}
          />
        )}

        {/* PAID Stamp Overlay (Rotated Green Stamp — prevents reuse) */}
        {isPaid && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/45 backdrop-blur-[1px] rounded-2xl select-none">
            <div className="rotate-[-12deg] border-4 border-emerald-600 bg-white/95 text-emerald-700 px-5 py-2 rounded-2xl shadow-xl text-center">
              <div className="text-2xl font-extrabold tracking-widest flex items-center gap-1.5">
                <CheckCircle2 className="w-6 h-6 text-emerald-600" /> ✓ PAID
              </div>
              <div className="text-[10px] font-mono-code font-bold uppercase tracking-wider text-emerald-800">
                {payment.receiptNo} • QR LOCKED
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Student Name + Reg No below QR */}
      <div className="text-center p-3 rounded-2xl bg-cyan-50/80 dark:bg-slate-800/80 border border-cyan-500/20 mb-4">
        <div className="text-base font-bold text-slate-900 dark:text-white">
          {student.name}
        </div>
        <div className="text-xs font-mono-code font-semibold text-[#00838F] dark:text-cyan-300">
          {student.regNo} • +91 {student.mobile}
        </div>
        <div className="text-[11px] text-slate-500 mt-1 truncate">
          UPI ID: <span className="font-mono-code font-bold">{settings.upi_id}</span>
        </div>
      </div>

      {/* Action Buttons Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={handleDownloadPng}
          className="py-2 px-3 rounded-xl crystal-glass text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white transition flex items-center justify-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5 text-[#00838F]" /> Download PNG
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className="py-2 px-3 rounded-xl crystal-glass text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white transition flex items-center justify-center gap-1.5"
        >
          <Printer className="w-3.5 h-3.5 text-[#00838F]" /> Print QR
        </button>

        <button
          type="button"
          onClick={handleCopyUpiId}
          className="py-2 px-3 rounded-xl crystal-glass text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white transition flex items-center justify-center gap-1.5"
        >
          <Copy className="w-3.5 h-3.5 text-[#00838F]" /> Copy UPI ID
        </button>

        {!isPaid && (
          <a
            href={upiUri}
            onClick={() =>
              notify("Launching UPI payment app with pre-filled amount...", "info")
            }
            className="py-2 px-3 rounded-xl bg-[#00838F]/15 text-[#00695C] dark:text-cyan-300 text-xs font-bold hover:bg-[#00838F] hover:text-white transition flex items-center justify-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open in UPI App
          </a>
        )}

        <button
          type="button"
          onClick={handleWhatsAppShare}
          className="py-2 px-3 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-600 hover:text-white transition flex items-center justify-center gap-1.5"
        >
          <Share2 className="w-3.5 h-3.5" /> WhatsApp Share
        </button>

        {isAdminOrStaff && !isPaid && onMarkAsPaidClick && (
          <button
            type="button"
            onClick={() => onMarkAsPaidClick(payment)}
            className="water-ripple-btn crystal-hero-gradient text-white py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-md"
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> Mark as Paid
          </button>
        )}

        {isPaid && onDownloadReceiptClick && (
          <button
            type="button"
            onClick={() => onDownloadReceiptClick(payment)}
            className="col-span-2 sm:col-span-2 water-ripple-btn crystal-hero-gradient text-white py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-md"
          >
            <FileText className="w-3.5 h-3.5" /> View / Download Official Receipt
          </button>
        )}
      </div>

      {/* Student-Side "I have paid" verification notification trigger */}
      {!isAdminOrStaff && !isPaid && (
        <div className="mt-4 pt-3 border-t border-cyan-500/20 text-center">
          {claimedPaid ? (
            <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
              ✓ Payment notification sent! Your payment ({payment.invoiceNo || payment.receiptNo}) will be verified by admin shortly.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                Payment done? Click to notify Admin for instant verification:
              </span>
              <button
                type="button"
                onClick={() => {
                  setClaimedPaid(true);
                  onStudentClaimPaidClick?.(payment);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-[#00695C] text-white text-xs font-bold hover:opacity-95 transition shrink-0"
              >
                ✓ I Have Paid
              </button>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
