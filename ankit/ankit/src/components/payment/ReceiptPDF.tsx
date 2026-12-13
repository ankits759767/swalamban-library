"use client";

import React from "react";
import { motion } from "framer-motion";
import { jsPDF } from "jspdf";
import JSZip from "jszip";
import {
  Download,
  Printer,
  Share2,
  CheckCircle2,
  X,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import {
  PaymentItem,
  StudentItem,
  PaymentSettingsMap,
} from "@/types/crystal";
import {
  generateStyledQrWithLogo,
  generateUPIString,
} from "@/lib/upi/generateUPIString";

export interface FullReceiptPayload {
  payment: PaymentItem;
  student: StudentItem;
  seatNumber?: string;
  shiftName?: string;
  settings: PaymentSettingsMap;
}

export async function generateAndDownloadPaymentReceiptPDF(
  payload: FullReceiptPayload
) {
  const { payment, student, seatNumber = "A1", shiftName = "Full Day", settings } =
    payload;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  // Water-Crystal Header Banner
  doc.setFillColor(0, 131, 143);
  doc.rect(0, 0, 210, 44, "F");
  doc.setFillColor(0, 105, 92);
  doc.rect(0, 41, 210, 3, "F");

  // Library Logo Emblem Box
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(15, 9, 24, 24, 4, 4, "F");
  doc.setTextColor(0, 131, 143);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(settings.qr_logo_url || "CD", 27, 23, { align: "center" });

  // Library Name & Address
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(
    (settings.display_name || "CRYSTALDESK STUDY SANCTUARY").toUpperCase(),
    44,
    17
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(
    settings.library_address ||
      "Plot 18, Knowledge Crystal Enclave, Rajendra Nagar, New Delhi - 110060",
    44,
    24
  );
  doc.text(
    `UPI Receiver ID: ${settings.upi_id}  |  Helpline: ${
      settings.library_phone || "+91 98110-44200"
    }`,
    44,
    30.5
  );

  // Official Receipt Strip
  doc.setFillColor(224, 247, 250);
  doc.roundedRect(15, 52, 180, 24, 3, 3, "F");

  doc.setTextColor(0, 105, 92);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(`OFFICIAL PAYMENT RECEIPT: ${payment.receiptNo}`, 21, 61);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(26, 32, 44);
  doc.text(
    `Invoice No: ${payment.invoiceNo || payment.receiptNo}`,
    21,
    67.5
  );
  doc.text(
    `Receipt Date: ${payment.paidAt || new Date().toISOString().split("T")[0]}`,
    21,
    73
  );

  doc.setFont("helvetica", "bold");
  doc.text(`Status: ${payment.status.toUpperCase()}`, 132, 61);
  doc.setFont("helvetica", "normal");
  doc.text(`Payment Mode: ${payment.mode}`, 132, 67.5);
  doc.text(`UTR / Ref No: ${payment.utr || payment.qrRef}`, 132, 73);

  // Student Details Section
  doc.setTextColor(0, 131, 143);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("SCHOLAR & MEMBERSHIP DETAILS", 15, 88);
  doc.setDrawColor(128, 222, 234);
  doc.line(15, 90.5, 195, 90.5);

  doc.setTextColor(26, 32, 44);
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text(`Scholar Name:`, 15, 98);
  doc.setFont("helvetica", "normal");
  doc.text(`${student.name} (S/D/o ${student.fatherName})`, 46, 98);

  doc.setFont("helvetica", "bold");
  doc.text(`Registration No:`, 120, 98);
  doc.setFont("helvetica", "normal");
  doc.text(student.regNo, 152, 98);

  doc.setFont("helvetica", "bold");
  doc.text(`Mobile & Email:`, 15, 105);
  doc.setFont("helvetica", "normal");
  doc.text(`+91 ${student.mobile}  |  ${student.email}`, 46, 105);

  doc.setFont("helvetica", "bold");
  doc.text(`Seat & Shift:`, 120, 105);
  doc.setFont("helvetica", "normal");
  doc.text(`Seat ${seatNumber} (${shiftName})`, 152, 105);

  doc.setFont("helvetica", "bold");
  doc.text(`Valid Until:`, 15, 112);
  doc.setFont("helvetica", "normal");
  doc.text(`${student.expiryDate} (${student.status})`, 46, 112);

  // Payment Breakdown Table
  doc.setFillColor(0, 105, 92);
  doc.rect(15, 122, 180, 10, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("PURPOSE & BILLING PERIOD", 21, 128.5);
  doc.text("MODE / UTR", 112, 128.5);
  doc.text("AMOUNT (INR)", 160, 128.5);

  doc.setTextColor(26, 32, 44);
  doc.setFont("helvetica", "normal");
  doc.rect(15, 132, 180, 14);
  doc.text(
    `${payment.purpose || "Library Fee"} — Period: ${
      payment.period || payment.billingCycle
    }`,
    21,
    140.5
  );
  doc.text(
    `${payment.mode} (${(payment.utr || payment.qrRef).slice(0, 14)})`,
    112,
    140.5
  );
  doc.setFont("helvetica", "bold");
  doc.text(`Rs. ${payment.amount.toLocaleString("en-IN")}.00`, 160, 140.5);

  // Total Box
  doc.setFillColor(224, 247, 250);
  doc.rect(15, 146, 180, 14, "F");
  doc.setTextColor(0, 105, 92);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("TOTAL AMOUNT RECEIVED", 21, 155);
  doc.text(`Rs. ${payment.amount.toLocaleString("en-IN")}.00`, 160, 155);

  if (payment.notes) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(74, 85, 104);
    doc.text(`Admin Notes: ${payment.notes}`, 15, 168);
  }

  // Embed Verification QR
  const verifyQr = await generateStyledQrWithLogo({
    payload: `CRYSTALDESK-VERIFIED-RECEIPT|${payment.receiptNo}|${student.regNo}|INR:${payment.amount}|UTR:${payment.utr || payment.qrRef}`,
    qrColor: settings.qr_color || "#00838F",
    centerLabel: settings.qr_logo_url || "CD",
  });
  if (verifyQr) {
    doc.addImage(verifyQr, "PNG", 15, 176, 36, 36);
  }

  // PAID Stamp Box in PDF
  if (payment.status === "Paid") {
    doc.setDrawColor(16, 185, 129);
    doc.setLineWidth(1);
    doc.roundedRect(142, 180, 48, 18, 3, 3, "S");
    doc.setTextColor(16, 185, 129);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("VERIFIED PAID", 166, 191, { align: "center" });
  }

  // Thank You Note
  doc.setTextColor(0, 131, 143);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(
    "Thank you for your payment! Wishing you focused study hours & top exam ranks.",
    56,
    188
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Verified by: ${payment.markedBy || "Library Administration"}  |  Computer Generated Official Receipt`,
    56,
    195
  );
  doc.text(
    `Bank Record: ${settings.bank_account_name || "CrystalDesk"} (IFSC: ${
      settings.bank_ifsc || "ICIC0000182"
    })`,
    56,
    201
  );

  doc.save(`${payment.receiptNo}_${student.regNo}.pdf`);
}

/**
 * Generates an A4 Printable Sheet with 6 Payment QRs per page (2 columns x 3 rows)
 */
export async function generateBulkQrA4PrintSheetPDF(
  items: Array<{
    student: StudentItem;
    amount: number;
    purpose: string;
    period: string;
    invoiceNo: string;
    upiUri?: string;
  }>,
  settings: PaymentSettingsMap
) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  // 2 columns x 3 rows = 6 cards per A4 page
  const cardWidth = 90;
  const cardHeight = 84;
  const marginX = 12;
  const marginY = 14;
  const gapX = 6;
  const gapY = 6;

  for (let i = 0; i < items.length; i++) {
    const indexOnPage = i % 6;
    if (i > 0 && indexOnPage === 0) {
      doc.addPage();
    }

    const col = indexOnPage % 2;
    const row = Math.floor(indexOnPage / 2);
    const x = marginX + col * (cardWidth + gapX);
    const y = marginY + row * (cardHeight + gapY);

    const item = items[i];
    const upiUri =
      item.upiUri ||
      generateUPIString({
        upiId: settings.upi_id,
        displayName: settings.display_name,
        amount: item.amount,
        regNo: item.student.regNo,
        purpose: item.purpose,
        invoiceNo: item.invoiceNo,
      });

    // Card Background & Border
    doc.setFillColor(240, 253, 254);
    doc.setDrawColor(0, 131, 143);
    doc.setLineWidth(0.5);
    doc.roundedRect(x, y, cardWidth, cardHeight, 4, 4, "FD");

    // Top Header Strip
    doc.setFillColor(0, 131, 143);
    doc.roundedRect(x, y, cardWidth, 12, 4, 4, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text(
      (settings.display_name || "CRYSTALDESK LIBRARY").toUpperCase(),
      x + cardWidth / 2,
      y + 7.5,
      { align: "center" }
    );

    // Amount in Big Bold
    doc.setTextColor(0, 105, 92);
    doc.setFontSize(13);
    doc.text(
      `Rs. ${item.amount.toLocaleString("en-IN")}.00`,
      x + cardWidth / 2,
      y + 19,
      { align: "center" }
    );

    // QR Code Image
    const qrDataUrl = await generateStyledQrWithLogo({
      payload: upiUri,
      qrColor: settings.qr_color || "#00838F",
      centerLabel: settings.qr_logo_url || "CD",
    });
    if (qrDataUrl) {
      doc.addImage(qrDataUrl, "PNG", x + 23, y + 21.5, 44, 44);
    }

    // Student Name & Reg No below QR
    doc.setTextColor(26, 32, 44);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text(item.student.name, x + cardWidth / 2, y + 71, {
      align: "center",
    });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(74, 85, 104);
    doc.text(
      `${item.student.regNo}  |  ${item.purpose} (${item.period})`,
      x + cardWidth / 2,
      y + 76,
      { align: "center" }
    );
    doc.text(
      `UPI: ${settings.upi_id}  |  ${item.invoiceNo}`,
      x + cardWidth / 2,
      y + 80.5,
      { align: "center" }
    );
  }

  doc.save(`CrystalDesk-Bulk-Payment-QRs-${items.length}-Students.pdf`);
}

/**
 * Generates a downloadable ZIP archive containing high-res PNG QR codes for all selected students
 */
export async function generateBulkQrZipDownload(
  items: Array<{
    student: StudentItem;
    amount: number;
    purpose: string;
    period: string;
    invoiceNo: string;
    upiUri?: string;
  }>,
  settings: PaymentSettingsMap
) {
  const zip = new JSZip();
  const folder = zip.folder("CrystalDesk_UPI_Payment_QRs");

  for (const item of items) {
    const upiUri =
      item.upiUri ||
      generateUPIString({
        upiId: settings.upi_id,
        displayName: settings.display_name,
        amount: item.amount,
        regNo: item.student.regNo,
        purpose: item.purpose,
        invoiceNo: item.invoiceNo,
      });

    const dataUrl = await generateStyledQrWithLogo({
      payload: upiUri,
      qrColor: settings.qr_color || "#00838F",
      centerLabel: settings.qr_logo_url || "CD",
    });

    if (dataUrl && folder) {
      const base64Data = dataUrl.replace(/^data:image\/png;base64,/, "");
      const safeName = item.student.name.replace(/[^a-zA-Z0-9]/g, "_");
      folder.file(
        `${item.student.regNo}_${safeName}_Rs${item.amount}.png`,
        base64Data,
        { base64: true }
      );
    }
  }

  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `CrystalDesk_UPI_QRs_${items.length}_Students.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildWhatsAppReceiptLink(payload: FullReceiptPayload): string {
  const { payment, student, settings } = payload;
  const cleanPhone = student.mobile.replace(/\D/g, "").slice(-10);
  const msg =
    `*${settings.display_name} — Official Payment Receipt*\n` +
    `------------------------------------\n` +
    `🧾 *Receipt No:* ${payment.receiptNo}\n` +
    `👤 *Student:* ${student.name} (${student.regNo})\n` +
    `💰 *Amount Paid:* ₹${payment.amount.toLocaleString("en-IN")}\n` +
    `📌 *Purpose:* ${payment.purpose || "Library Fee"} (${
      payment.period || payment.billingCycle
    })\n` +
    `💳 *Mode:* ${payment.mode} (UTR: ${payment.utr || payment.qrRef})\n` +
    `📅 *Date:* ${payment.paidAt || new Date().toISOString().split("T")[0]}\n` +
    `------------------------------------\n` +
    `✅ *Status: VERIFIED PAID*\n` +
    `Thank you for studying at ${settings.display_name}!`;

  return `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(msg)}`;
}

interface ModalProps {
  data: FullReceiptPayload | null;
  onClose: () => void;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

export default function ReceiptPDFModal({ data, onClose, notify }: ModalProps) {
  if (!data) return null;
  const { payment, student, seatNumber = "A1", shiftName = "Full Day", settings } =
    data;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.94, opacity: 0 }}
        className="crystal-glass-elevated rounded-3xl max-w-xl w-full overflow-hidden border-2 border-[#00838F]/40 shadow-2xl"
      >
        {/* Top Crystal Banner */}
        <div className="crystal-hero-gradient p-6 text-white flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white text-[#00838F] font-bold text-lg flex items-center justify-center shadow-md">
              {settings.qr_logo_url || "CD"}
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest opacity-90 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> OFFICIAL FEE RECEIPT
              </div>
              <h3 className="text-xl font-bold">{settings.display_name}</h3>
              <p className="text-xs text-cyan-100 truncate max-w-xs sm:max-w-sm">
                {settings.library_address}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/20 hover:bg-white/30 text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Receipt Body */}
        <div className="p-6 space-y-5 relative">
          {/* Rotated Green PAID Stamp Overlay */}
          {payment.status === "Paid" && (
            <div className="absolute top-6 right-6 pointer-events-none select-none rotate-[-10deg] border-2 border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-3.5 py-1 rounded-xl font-mono-code font-extrabold text-sm tracking-widest shadow-sm">
              ✓ PAID & VERIFIED
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-cyan-50/75 dark:bg-slate-800/80 border border-cyan-500/25 text-xs">
            <div>
              <span className="text-slate-500 block">Receipt Number</span>
              <span className="font-mono-code font-bold text-sm text-[#00695C] dark:text-cyan-300">
                {payment.receiptNo}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Receipt Date</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {payment.paidAt || payment.dueDate}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">UTR / Reference</span>
              <span className="font-mono-code font-bold text-slate-800 dark:text-slate-200">
                {payment.utr || payment.qrRef}
              </span>
            </div>
          </div>

          <div className="space-y-2.5 text-xs border-b border-cyan-500/20 pb-4">
            <div className="flex justify-between">
              <span className="text-slate-500">Scholar Name & Reg No:</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {student.name} ({student.regNo})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Mobile & Allotted Seat:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                +91 {student.mobile} • Seat {seatNumber} ({shiftName})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Purpose & Billing Period:</span>
              <span className="font-bold text-[#00838F] dark:text-cyan-300">
                {payment.purpose || "Library Fee"} ({payment.period || payment.billingCycle})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Payment Mode & Receiver UPI:</span>
              <span className="font-mono-code font-semibold text-slate-700 dark:text-slate-300">
                {payment.mode} → {settings.upi_id}
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-r from-[#00838F]/15 to-[#00695C]/15 border border-[#00838F]/30 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#00695C] dark:text-cyan-300">
                Total Amount Received
              </div>
              <div className="text-[11px] text-slate-500">
                Thank you for studying at {settings.display_name}!
              </div>
            </div>
            <div className="text-3xl font-extrabold font-mono-code text-[#00695C] dark:text-cyan-300">
              ₹{payment.amount.toLocaleString("en-IN")}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              onClick={async () => {
                await generateAndDownloadPaymentReceiptPDF(data);
                notify(`Receipt ${payment.receiptNo} PDF downloaded ✓`, "success");
              }}
              className="water-ripple-btn crystal-hero-gradient text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg"
            >
              <Download className="w-4 h-4" /> Download PDF Receipt
            </button>

            <button
              onClick={() => {
                window.print();
              }}
              className="px-4 py-2.5 rounded-xl crystal-glass text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> Print
            </button>

            <a
              href={buildWhatsAppReceiptLink(data)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                notify(
                  `Opening WhatsApp receipt for ${student.name} (+91 ${student.mobile}) ✓`,
                  "success"
                )
              }
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow transition"
            >
              <Share2 className="w-4 h-4" /> Send on WhatsApp
            </a>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
