"use client";

import Image from "next/image";
import AttendanceScanner from "@/components/attendance-scanner";

import { monthLabel } from "@/lib/dates";
import PaymentQrPreview from "@/components/payment/PaymentQrPreview";
import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  QrCode,
  Download,
  Share2,
  BellRing,
  CheckCircle2,
  ScanLine,
  Printer,
  Plus,
  Search,
  FileSpreadsheet,
  X,
  Sparkles,
  RotateCcw,
  Layers,
  Archive,
  Calendar,
} from "lucide-react";
import {
  AppStateData,
  PaymentItem,
  StudentItem,
  UserRole,
} from "@/types/app";
import { apiFetch } from "@/lib/apiClient";
import {
  generateQrDataUrl,
  buildUpiPaymentUri,
  buildStudentIdQrPayload,
  downloadPrintableA6IdCardPdf,
} from "@/lib/pdf-and-qr";
import PaymentQRCard from "@/components/payment/PaymentQRCard";
import ReceivePaymentModal from "@/components/payment/ReceivePaymentModal";
import MarkPaidModal from "@/components/payment/MarkPaidModal";
import ReceiptPDFModal, {
  FullReceiptPayload,
  generateAndDownloadPaymentReceiptPDF,
  generateBulkQrA4PrintSheetPDF,
  generateBulkQrZipDownload,
} from "@/components/payment/ReceiptPDF";

interface Props {
  data: AppStateData;
  activeSubTab: "fees" | "qr";
  role?: UserRole;
  byUser?: string;
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

export default function FeesAndQrModule({
  data,
  activeSubTab,
  role = "VIEWER",
  byUser = "Academy Staff",
  onRefresh,
  notify,
}: Props) {
  // Payment History Filters
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [purposeFilter, setPurposeFilter] = useState<string>("ALL");
  const [shiftFilter, setShiftFilter] = useState<string>("ALL");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Modals State
  const [showReceiveModal, setShowReceiveModal] = useState<boolean>(false);
  const [receiveTargetStudent, setReceiveTargetStudent] =
    useState<StudentItem | null>(null);

  const [inspectQrPayment, setInspectQrPayment] =
    useState<PaymentItem | null>(null);
  const [markPaidTarget, setMarkPaidTarget] = useState<PaymentItem | null>(
    null
  );
  const [receiptPreviewData, setReceiptPreviewData] =
    useState<FullReceiptPayload | null>(null);

  // Bulk Payment QR Selection State
  const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);
  const [bulkPurpose, setBulkPurpose] = useState<string>("Library Fee");
  const [bulkPeriod, setBulkPeriod] = useState<string>(monthLabel());
  const [bulkProcessing, setBulkProcessing] = useState<boolean>(false);

  // Multi-Purpose QR Hub State ("qr" tab)
  const [qrMode, setQrMode] = useState<"id_card" | "attendance" | "upi">(
    "id_card"
  );
  const [selectedQrStudentId, setSelectedQrStudentId] = useState<number>(
    data.students[0]?.id || 1
  );
  const [studentIdQrImg, setStudentIdQrImg] = useState<string>("");
  const [scannedPreview, setScannedPreview] = useState<StudentItem | null>(
    null
  );
  const [scanInputRegNo, setScanInputRegNo] = useState<string>("");
  const [attendanceGateQrImg, setAttendanceGateQrImg] = useState<string>("");
  const [markingAttendance, setMarkingAttendance] = useState(false);
  const [customUpiAmount, setCustomUpiAmount] = useState<string>("2600");
  const [customUpiQrImg, setCustomUpiQrImg] = useState<string>("");

  const currentQrStudent =
    data.students.find((s) => s.id === selectedQrStudentId) || data.students[0];

  const getStudentDetails = useCallback((stu: StudentItem) => {
    const shift = data.shifts.find((sh) => sh.id === stu.shiftId);
    const seat = data.seats.find((se) => se.id === stu.seatId);
    const bed = data.hostelBeds.find((b) => b.id === stu.hostelBedId);
    const stuPayments = data.payments.filter((p) => p.studentId === stu.id);
    const hasPending = stuPayments.some(
      (p) => p.status === "Pending" || p.status === "Overdue"
    );
    return {
      shiftName: shift?.name || "Full Day Executive",
      shiftTiming: shift
        ? `${shift.startTime} - ${shift.endTime}`
        : "06:00 AM - 10:00 PM",
      seatNumber: seat?.seatNumber || "Unassigned",
      hostelBed: bed?.bedNo || null,
      feeStatus: hasPending ? "Pending Due" : "Paid & Verified",
    };
  }, [data.shifts, data.seats, data.hostelBeds, data.payments]);

  useEffect(() => {
    if (currentQrStudent) {
      const details = getStudentDetails(currentQrStudent);
      const payload = buildStudentIdQrPayload({
        regNo: currentQrStudent.regNo,
        name: currentQrStudent.name,
        fatherName: currentQrStudent.fatherName,
        mobile: currentQrStudent.mobile,
        email: currentQrStudent.email,
        examTarget: currentQrStudent.examTarget,
        shiftName: details.shiftName,
        shiftTiming: details.shiftTiming,
        seatNumber: details.seatNumber,
        hostelBed: details.hostelBed,
        feeStatus: details.feeStatus,
        joinDate: currentQrStudent.joinDate,
        expiryDate: currentQrStudent.expiryDate,
      });
      generateQrDataUrl(payload, "#3B4219").then(setStudentIdQrImg);
    }
  }, [currentQrStudent, getStudentDetails]);

  useEffect(() => {
    generateQrDataUrl(
      `SWALAMBAN-GATE-CHECKIN|${new Date().toISOString().split("T")[0]}|HALL-A`,
      "#3B4219"
    ).then(setAttendanceGateQrImg);
  }, []);

  useEffect(() => {
    if (currentQrStudent) {
      const uri = buildUpiPaymentUri({
        upiId: data.paymentSettings.upi_id,
        payeeName: data.paymentSettings.display_name,
        studentName: currentQrStudent.name,
        regNo: currentQrStudent.regNo,
        amount: Number(customUpiAmount || 1500),
        receiptNo: `QRC-${currentQrStudent.regNo.slice(-4)}`,
      });
      generateQrDataUrl(uri, "#3B4219").then(setCustomUpiQrImg);
    }
  }, [currentQrStudent, customUpiAmount, data.paymentSettings.upi_id, data.paymentSettings.display_name]);

  const openReceiptModalForPayment = (pay: PaymentItem) => {
    const stu =
      data.students.find((s) => s.id === pay.studentId) || data.students[0];
    const seat = data.seats.find((se) => se.id === stu?.seatId);
    const shift = data.shifts.find((sh) => sh.id === stu?.shiftId);
    setReceiptPreviewData({
      payment: pay,
      student: stu,
      seatNumber: seat?.seatNumber || "A1",
      shiftName: shift?.name || "Full Day",
      settings: data.paymentSettings,
    });
  };

  const handleRefundPayment = async (pay: PaymentItem) => {
    const reference = window.prompt("Enter the actual refund reference after transferring money outside this app:");
    if (!reference?.trim()) return;
    const res = await apiFetch("/api/payment/mark-paid", {
      method: "POST",
      body: JSON.stringify({
        paymentId: pay.id,
        action: "refund",
        notes: reference.trim(),
        byUser,
        role,
      }),
    });
    if (res.ok) {
      await onRefresh();
      notify(`Manual refund recorded for ${pay.receiptNo}. No money transferred by this app.`, "info");
    } else {
      const err = await res.json();
      notify(err.error || "Could not record refund", "error");
    }
  };

  const handleSendDueReminder = async (inv: PaymentItem) => {
    const stu = data.students.find((s) => s.id === inv.studentId);
    const res = await apiFetch("/api/payments", {
      method: "POST",
      body: JSON.stringify({
        action: "send_reminder",
        studentId: inv.studentId,
        amount: inv.amount,
        dueDate: inv.dueDate,
      }),
    });
    if (res.ok) {
      await onRefresh();
      notify(
        `In-app reminder saved for ${stu?.name}. Use WhatsApp share to send it manually.`,
        "success"
      );
    }
  };

  const toggleStudentSelection = (studentId: number) => {
    setSelectedStudentIds((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : [...prev, studentId]
    );
  };

  const handleSelectAllStudents = () => {
    if (selectedStudentIds.length === data.students.length) {
      setSelectedStudentIds([]);
    } else {
      setSelectedStudentIds(data.students.map((s) => s.id));
    }
  };

  const handleBulkGenerateAndExport = async (
    exportType: "zip" | "print_sheet"
  ) => {
    const targetIds =
      selectedStudentIds.length > 0
        ? selectedStudentIds
        : data.students.map((s) => s.id);

    const payloadItems = targetIds
      .map((id) => {
        const stu = data.students.find((s) => s.id === id);
        if (!stu) return null;
        const shift = data.shifts.find((sh) => sh.id === stu.shiftId);
        return {
          studentId: stu.id,
          amount: shift?.price || 1500,
        };
      })
      .filter(Boolean) as Array<{ studentId: number; amount: number }>;

    try {
      setBulkProcessing(true);
      const res = await apiFetch("/api/payment/create", {
        method: "POST",
        body: JSON.stringify({
          action: "create_bulk",
          items: payloadItems,
          purpose: bulkPurpose,
          period: bulkPeriod,
          byUser,
          role,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error || "Bulk QR generation failed", "error");
        return;
      }

      await onRefresh();

      const formattedForExport = (json.created || []).map(
        (entry: {
          student: StudentItem;
          payment: PaymentItem;
          upiUri: string;
        }) => ({
          student: entry.student,
          amount: entry.payment.amount,
          purpose: entry.payment.purpose || bulkPurpose,
          period: entry.payment.period || bulkPeriod,
          invoiceNo: entry.payment.invoiceNo || entry.payment.receiptNo,
          upiUri: entry.upiUri,
        })
      );

      if (exportType === "zip") {
        await generateBulkQrZipDownload(
          formattedForExport,
          data.paymentSettings
        );
        notify(
          `Generated ${formattedForExport.length} Pending Invoices & downloaded ZIP of QRs ✓`,
          "success"
        );
      } else {
        await generateBulkQrA4PrintSheetPDF(
          formattedForExport,
          data.paymentSettings
        );
        notify(
          `Generated ${formattedForExport.length} QRs & downloaded A4 Print Sheet (6 QRs/page) ✓`,
          "success"
        );
      }
      setSelectedStudentIds([]);
    } catch {
      notify("Error during bulk QR generation.", "error");
    } finally {
      setBulkProcessing(false);
    }
  };

  // Filtered Payment History
  const filteredPayments = data.payments.filter((p) => {
    const stu = data.students.find((s) => s.id === p.studentId);
    if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
    if (purposeFilter !== "ALL") {
      const pPurpose = (p.purpose || p.billingCycle || "").toLowerCase();
      if (!pPurpose.includes(purposeFilter.toLowerCase())) return false;
    }
    if (shiftFilter !== "ALL" && String(stu?.shiftId) !== shiftFilter) {
      return false;
    }
    const recordDate = p.paidAt || p.dueDate;
    if (dateFrom && recordDate < dateFrom) return false;
    if (dateTo && recordDate > dateTo) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = stu?.name.toLowerCase().includes(q);
      const matchReg = stu?.regNo.toLowerCase().includes(q);
      const matchRcp = p.receiptNo.toLowerCase().includes(q);
      const matchInv = (p.invoiceNo || "").toLowerCase().includes(q);
      const matchUtr = (p.utr || "").toLowerCase().includes(q);
      if (!matchName && !matchReg && !matchRcp && !matchInv && !matchUtr)
        return false;
    }
    return true;
  });

  // Export filtered payments to CSV / Excel
  const handleExportCsv = () => {
    const headers = [
      "Date",
      "Invoice No",
      "Receipt No",
      "Student Name",
      "Reg No",
      "Mobile",
      "Amount (INR)",
      "Purpose",
      "Period",
      "Mode",
      "Status",
      "UTR / Ref",
      "Verified By",
    ];
    const rows = filteredPayments.map((p) => {
      const stu = data.students.find((s) => s.id === p.studentId);
      return [
        p.paidAt || p.dueDate,
        p.invoiceNo || p.receiptNo,
        p.receiptNo,
        `"${(stu?.name || "Scholar").replace(/"/g, '""')}"`,
        stu?.regNo || "-",
        stu?.mobile || "-",
        p.amount,
        `"${(p.purpose || "Library Fee").replace(/"/g, '""')}"`,
        `"${(p.period || p.billingCycle).replace(/"/g, '""')}"`,
        p.mode,
        p.status,
        p.utr || p.qrRef,
        `"${(p.markedBy || "Admin").replace(/"/g, '""')}"`,
      ].join(",");
    });

    const csvContent = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Swalamban_Payment_History_${
      new Date().toISOString().split("T")[0]
    }.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify(
      `Exported ${filteredPayments.length} payment records to Excel/CSV ✓`,
      "success"
    );
  };

  const handleTriggerAttendanceScan = async (regNoToScan: string) => {
    try {
      setMarkingAttendance(true);
      const res = await apiFetch("/api/attendance", {
        method: "POST",
        body: JSON.stringify({
          regNo: regNoToScan,
          method: "Manual QR reference",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error || "Manual QR reference failed", "error");
        return;
      }
      await onRefresh();
      notify(json.message, "success");
    } finally {
      setMarkingAttendance(false);
    }
  };

  // Render Multi-Purpose QR Code Hub if activeSubTab === "qr"
  if (activeSubTab === "qr") {
    const stuDetails = currentQrStudent
      ? getStudentDetails(currentQrStudent)
      : null;

    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#4B5320] dark:text-lime-300">
              QR CODE HUB
            </span>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
              Student ID Cards (A6 PDF), Gate Attendance QR & Dynamic UPI QR
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "id_card", label: "1. Student ID Card QR (A6 PDF)" },
              { id: "attendance", label: "2. Attendance QR & Gate Log" },
              { id: "upi", label: "3. Dynamic Payment UPI QR" },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() =>
                  setQrMode(t.id as "id_card" | "attendance" | "upi")
                }
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                  qrMode === t.id
                    ? "brand-gradient text-white shadow-md"
                    : "app-surface text-slate-700 dark:text-slate-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {qrMode === "id_card" && currentQrStudent && stuDetails && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 app-surface-elevated rounded-3xl p-6 space-y-5">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Select Scholar to Generate / Print A6 ID Card
              </h3>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Choose Enrolled Scholar
                </label>
                <select
                  value={selectedQrStudentId}
                  onChange={(e) => {
                    setSelectedQrStudentId(Number(e.target.value));
                    setScannedPreview(null);
                  }}
                  className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-sm font-semibold"
                >
                  {data.students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.regNo} — {s.name} ({s.examTarget})
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-4 rounded-2xl bg-rose-50/75 dark:bg-slate-800/70 border border-[#4B5320]/20 space-y-2 text-xs">
                <div className="font-bold text-[#3B4219] dark:text-lime-300">
                  Embedded QR Payload Verification
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Scanning this QR reveals registration number, name, shift, seat, hostel bed, fee status and membership validity. Photo is shown on the ID card.
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    onClick={() => {
                      setScannedPreview(currentQrStudent);
                      notify(
                        `ID QR preview opened for ${currentQrStudent.name} (${currentQrStudent.regNo}).`,
                        "success"
                      );
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#4B5320] text-white font-bold flex items-center gap-1.5"
                  >
                    <ScanLine className="w-3.5 h-3.5" /> Preview ID QR
                  </button>
                  <button
                    onClick={() => {
                      downloadPrintableA6IdCardPdf({
                        regNo: currentQrStudent.regNo,
                        name: currentQrStudent.name,
                        fatherName: currentQrStudent.fatherName,
                        mobile: currentQrStudent.mobile,
                        email: currentQrStudent.email,
                        examTarget: currentQrStudent.examTarget,
                        shiftName: stuDetails.shiftName,
                        shiftTiming: stuDetails.shiftTiming,
                        seatNumber: stuDetails.seatNumber,
                        hostelBed: stuDetails.hostelBed,
                        feeStatus: stuDetails.feeStatus,
                        joinDate: currentQrStudent.joinDate,
                        expiryDate: currentQrStudent.expiryDate,
                      });
                      notify(
                        `Printable A6 ID Card PDF downloaded for ${currentQrStudent.name}!`,
                        "success"
                      );
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#3B4219] text-white font-bold flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print / Download A6 PDF
                  </button>
                </div>
              </div>

              {scannedPreview && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-xs space-y-1.5"
                >
                  <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> QR DECODED RESULT —
                    VERIFIED SCHOLAR
                  </div>
                  <div>
                    <strong>Name:</strong> {scannedPreview.name} (
                    {scannedPreview.regNo})
                  </div>
                  <div>
                    <strong>Shift & Seat:</strong> {stuDetails.shiftName} • Seat{" "}
                    {stuDetails.seatNumber}
                  </div>
                  <div>
                    <strong>Fee Status:</strong> {stuDetails.feeStatus} |{" "}
                    <strong>Valid Till:</strong> {scannedPreview.expiryDate}
                  </div>
                </motion.div>
              )}
            </div>

            <div className="lg:col-span-7 flex justify-center">
              <div className="w-full max-w-md rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border-2 border-[#4B5320]/40 shadow-2xl">
                <div className="brand-gradient p-6 text-white text-center relative">
                  <div className="text-[11px] font-bold tracking-widest uppercase opacity-90">
                    SWALAMBAN PHYSICAL ACADEMY
                  </div>
                  <div className="text-xl font-bold mt-0.5">
                    OFFICIAL SCHOLAR ID CARD (A6)
                  </div>
                  <div className="mt-2 inline-block px-4 py-1 rounded-full bg-white/20 text-xs font-mono-code font-bold">
                    {currentQrStudent.regNo}
                  </div>
                </div>

                <div className="p-6 text-center">
                  <Image unoptimized width={120} height={120}
                    src={currentQrStudent.photoUrl}
                    alt={currentQrStudent.name}
                    className="w-24 h-24 rounded-2xl object-cover mx-auto border-4 border-white dark:border-slate-800 shadow-lg -mt-14 bg-white"
                  />
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-3">
                    {currentQrStudent.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    S/D/o {currentQrStudent.fatherName} • +91{" "}
                    {currentQrStudent.mobile}
                  </p>

                  <div className="grid grid-cols-2 gap-3 my-5 text-left text-xs bg-rose-50/80 dark:bg-slate-800/80 p-4 rounded-2xl border border-[#4B5320]/20">
                    <div>
                      <span className="text-slate-500 block">Seat Allotted</span>
                      <span className="font-bold font-mono-code text-sm text-[#4B5320] dark:text-lime-300">
                        {stuDetails.seatNumber}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Shift Timing</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {stuDetails.shiftName}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Hostel Bed</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {stuDetails.hostelBed || "Day Scholar"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">
                        Fee & Validity
                      </span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {stuDetails.feeStatus} ({currentQrStudent.expiryDate})
                      </span>
                    </div>
                  </div>

                  {studentIdQrImg && (
                    <Image unoptimized width={120} height={120}
                      src={studentIdQrImg}
                      alt="Student QR"
                      className="w-44 h-44 mx-auto rounded-2xl border border-[#4B5320]/30 p-2 bg-white shadow-inner"
                    />
                  )}
                  <div className="text-[11px] text-slate-500 mt-3">
                    Scan at Entry Gate for Biometric/QR Attendance Check-In
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {qrMode === "attendance" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 app-surface-elevated rounded-3xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#4B5320]">
                    ENTRY GATE TERMINAL
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    QR Attendance Check-In / Out
                  </h3>
                </div>
                <ScanLine className="w-6 h-6 text-[#4B5320]" />
              </div>

              <div className="text-center p-4 rounded-2xl bg-white dark:bg-slate-900 border border-[#4B5320]/25">
                {attendanceGateQrImg && (
                  <Image unoptimized width={120} height={120}
                    src={attendanceGateQrImg}
                    alt="Gate Attendance QR"
                    className="w-40 h-40 mx-auto rounded-xl"
                  />
                )}
                <div className="text-xs font-bold text-slate-800 dark:text-white mt-2">
                  Reception Gate QR Terminal — Active
                </div>
                <div className="text-[11px] text-slate-500">
                  Scan Scholar QR or enter Registration No below to log timestamp
                </div>
              </div>

              <div className="space-y-3">
                <AttendanceScanner onScan={(regNo) => { setScanInputRegNo(regNo); void handleTriggerAttendanceScan(regNo); }} />
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Scan / Enter Scholar Reg No
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={scanInputRegNo}
                    onChange={(e) => setScanInputRegNo(e.target.value)}
                    placeholder="Registration No. (manual entry)"
                    className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-sm font-mono-code uppercase"
                  />
                  <button
                    disabled={markingAttendance}
                    onClick={() => handleTriggerAttendanceScan(scanInputRegNo)}
                    className="btn-shine brand-gradient text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md"
                  >
                    {markingAttendance ? "Scanning..." : "Record attendance"}
                  </button>
                </div>

                <div className="pt-2">
                  <div className="text-[11px] font-semibold text-slate-500 mb-2">
                    Manual registration shortcuts:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {data.students.slice(0, 6).map((stu) => (
                      <button
                        key={stu.id}
                        type="button"
                        onClick={() => {
                          setScanInputRegNo(stu.regNo);
                          handleTriggerAttendanceScan(stu.regNo);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-[#4B5320] hover:text-white text-[11px] font-mono-code font-bold text-[#3B4219] dark:text-lime-300 transition"
                      >
                        {stu.regNo} ({stu.name.split(" ")[0]})
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 app-surface-elevated rounded-3xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Today&apos;s Live Attendance Log ({data.attendance.length}{" "}
                    Entries)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Check-in and check-out timestamps recorded by camera scan or manual registration entry.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                  ● Live Sync
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#4B5320]/20 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-3">Scholar</th>
                      <th className="py-3 px-3">Seat</th>
                      <th className="py-3 px-3">Check-In</th>
                      <th className="py-3 px-3">Check-Out</th>
                      <th className="py-3 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#4B5320]/10 text-xs">
                    {data.attendance.map((att) => {
                      const stu = data.students.find(
                        (s) => s.id === att.studentId
                      );
                      return (
                        <tr
                          key={att.id}
                          className="hover:bg-white/40 dark:hover:bg-slate-800/40 transition"
                        >
                          <td className="py-3 px-3">
                            <div className="font-bold text-slate-900 dark:text-white">
                              {stu?.name || "Scholar"}
                            </div>
                            <div className="text-[11px] font-mono-code text-slate-500">
                              {stu?.regNo}
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono-code font-bold text-[#4B5320] dark:text-lime-300">
                            {att.seatNumber}
                          </td>
                          <td className="py-3 px-3 font-mono-code text-emerald-700 dark:text-emerald-400 font-semibold">
                            {att.checkIn}
                          </td>
                          <td className="py-3 px-3 font-mono-code text-slate-600 dark:text-slate-300">
                            {att.checkOut || "In Study Hall"}
                          </td>
                          <td className="py-3 px-3">
                            {att.checkOut ? (
                              <span className="px-2.5 py-1 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
                                Completed
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                                ● Checked In
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {qrMode === "upi" && <PaymentQrPreview />}

        {qrMode === "upi" && currentQrStudent && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 app-surface-elevated rounded-3xl p-6 space-y-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Dynamic UPI Payment QR Generator
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Select any student and enter the fee amount to generate an instant amount-locked UPI QR for GPay, PhonePe, Paytm, or BHIM.
              </p>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Select Student
                </label>
                <select
                  value={selectedQrStudentId}
                  onChange={(e) =>
                    setSelectedQrStudentId(Number(e.target.value))
                  }
                  className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-sm"
                >
                  {data.students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.regNo} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Pre-Filled Amount (INR)
                </label>
                <input
                  type="number"
                  value={customUpiAmount}
                  onChange={(e) => setCustomUpiAmount(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-sm font-mono-code font-bold"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setReceiveTargetStudent(currentQrStudent);
                  setShowReceiveModal(true);
                }}
                className="btn-shine brand-gradient text-white px-5 py-3 rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg"
              >
                <QrCode className="w-4 h-4" /> Create Tracked Invoice & Receive
                Payment QR
              </button>
            </div>

            <div className="lg:col-span-6 flex justify-center">
              <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-[#4B5320]/35 shadow-2xl text-center max-w-sm w-full">
                <div className="text-xs font-bold uppercase tracking-widest text-[#4B5320]">
                  SCAN & PAY INSTANT UPI
                </div>
                <div className="text-base font-bold text-slate-900 dark:text-white mt-1">
                  {currentQrStudent.name} ({currentQrStudent.regNo})
                </div>
                {customUpiQrImg && (
                  <Image unoptimized width={120} height={120}
                    src={customUpiQrImg}
                    alt="Dynamic UPI QR"
                    className="w-56 h-56 mx-auto my-4 rounded-2xl border border-[#4B5320]/30 p-2 bg-white"
                  />
                )}
                <div className="text-2xl font-bold font-mono-code text-[#3B4219] dark:text-lime-300">
                  ₹{Number(customUpiAmount || 0).toLocaleString("en-IN")}.00
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  UPI ID: {data.paymentSettings.upi_id}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // FEES & PAYMENT RECEIVE QR CONSOLE ("fees" mode)
  return (
    <div className="space-y-8">
      <PaymentQrPreview />
      {/* Header & Primary Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-[#4B5320] dark:text-lime-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> DIRECT MERCHANT UPI PAYMENT
            RECEIVE QR MODULE
          </span>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
            Receive Payments via UPI QR, Bulk QR Sheets & Official PDF Receipts
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Payee UPI:{" "}
            <span className="font-mono-code font-bold text-[#4B5320] dark:text-lime-300">
              {data.paymentSettings.upi_id}
            </span>{" "}
            ({data.paymentSettings.display_name})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleExportCsv}
            className="px-4 py-2.5 rounded-xl app-surface text-xs font-bold text-[#3B4219] dark:text-lime-300 hover:bg-white transition flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel / CSV
          </button>

          <button
            onClick={() => {
              setReceiveTargetStudent(null);
              setShowReceiveModal(true);
            }}
            className="btn-shine brand-gradient text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 shadow-lg"
          >
            <QrCode className="w-4 h-4" /> + Receive Payment (Generate UPI QR)
          </button>
        </div>
      </div>

      {/* Daily / Monthly Collection Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="app-surface rounded-2xl p-5 border-l-4 border-l-emerald-500">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Today&apos;s Live Collection
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono-code text-emerald-700 dark:text-emerald-400 mt-1">
            ₹{data.stats.todaysCollection.toLocaleString("en-IN")}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Direct to {data.paymentSettings.upi_id}
          </div>
        </div>

        <div className="app-surface rounded-2xl p-5 border-l-4 border-l-[#4B5320]">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Monthly Total Verified
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono-code text-[#4B5320] dark:text-lime-300 mt-1">
            ₹{data.stats.totalRevenueCollected.toLocaleString("en-IN")}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {data.payments.filter((p) => p.status === "Paid").length} Paid
            Receipts Issued
          </div>
        </div>

        <div className="app-surface rounded-2xl p-5 border-l-4 border-l-amber-500">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Pending / Awaiting Scan
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono-code text-amber-600 dark:text-amber-400 mt-1">
            ₹{data.stats.pendingFees.toLocaleString("en-IN")}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {
              data.payments.filter(
                (p) => p.status === "Pending" || p.status === "Overdue"
              ).length
            }{" "}
            Active Payment QRs
          </div>
        </div>

        <div className="app-surface rounded-2xl p-5 border-l-4 border-l-[#3B4219]">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Bulk QR Generator Ready
          </div>
          <div className="text-lg font-bold text-slate-900 dark:text-white mt-1">
            {selectedStudentIds.length > 0
              ? `${selectedStudentIds.length} Scholars Selected`
              : `All ${data.students.length} Scholars`}
          </div>
          <div className="text-xs text-[#3B4219] dark:text-lime-300 font-semibold mt-1">
            ZIP Archive + A4 Sheet (6 QRs/Page)
          </div>
        </div>
      </div>

      {/* BULK PAYMENT QR GENERATOR PANEL */}
      <div className="app-surface-elevated rounded-3xl p-5 sm:p-6 border border-[#4B5320]/30">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl brand-gradient text-white flex items-center justify-center shadow">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Bulk Payment QR Generator (ZIP + Printable A4 Sheet — 6 QRs per Page)
              </h3>
              <p className="text-xs text-slate-500">
                Select scholars below to batch-create pending UPI invoices and download their styled QR codes.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSelectAllStudents}
              className="px-3.5 py-2 rounded-xl app-surface text-xs font-bold text-[#4B5320] dark:text-lime-300"
            >
              {selectedStudentIds.length === data.students.length
                ? "Deselect All"
                : `Select All (${data.students.length})`}
            </button>

            <select
              value={bulkPurpose}
              onChange={(e) => setBulkPurpose(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-xs font-bold"
            >
              <option value="Library Fee">Purpose: Library Fee</option>
              <option value="Renewal">Purpose: Renewal</option>
              <option value="Hostel Rent">Purpose: Hostel Rent</option>
              <option value="Fine">Purpose: Fine</option>
            </select>

            <input
              type="text"
              value={bulkPeriod}
              onChange={(e) => setBulkPeriod(e.target.value)}
              placeholder={`Period (e.g., ${monthLabel()})`}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-xs font-semibold w-32"
            />

            <button
              type="button"
              disabled={bulkProcessing}
              onClick={() => handleBulkGenerateAndExport("zip")}
              className="px-4 py-2 rounded-xl bg-[#3B4219] hover:bg-[#2F3615] text-white text-xs font-bold flex items-center gap-1.5 shadow transition disabled:opacity-50"
            >
              <Archive className="w-3.5 h-3.5" />
              {bulkProcessing ? "Generating..." : "Download Bulk QRs (.ZIP)"}
            </button>

            <button
              type="button"
              disabled={bulkProcessing}
              onClick={() => handleBulkGenerateAndExport("print_sheet")}
              className="btn-shine brand-gradient text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow transition disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              {bulkProcessing
                ? "Generating..."
                : "Print A4 Sheet (6 QRs/Page PDF)"}
            </button>
          </div>
        </div>

        {/* Selectable Scholar Pills */}
        <div className="flex flex-wrap gap-2">
          {data.students.map((stu) => {
            const isSel = selectedStudentIds.includes(stu.id);
            const shift = data.shifts.find((sh) => sh.id === stu.shiftId);
            return (
              <button
                key={stu.id}
                type="button"
                onClick={() => toggleStudentSelection(stu.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-2 ${
                  isSel
                    ? "bg-[#4B5320] text-white border-transparent shadow-sm"
                    : "bg-white/75 dark:bg-slate-900/70 border-[#4B5320]/20 text-slate-700 dark:text-slate-300 hover:border-[#4B5320]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={isSel}
                  readOnly
                  className="rounded text-[#4B5320] pointer-events-none"
                />
                <span>{stu.name}</span>
                <span className="font-mono-code text-[10px] opacity-80">
                  ({stu.regNo} • ₹{shift?.price || 1500})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters Bar: Status, Purpose, Shift, Date Range & Search */}
      <div className="app-surface rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Status Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "ALL", label: "All Invoices" },
              { id: "Paid", label: "🟢 PAID" },
              { id: "Pending", label: "🟡 PENDING" },
              { id: "Overdue", label: "🔴 OVERDUE" },
              { id: "Refunded", label: "⚪ REFUNDED" },
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => setStatusFilter(st.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                  statusFilter === st.id
                    ? "brand-gradient text-white shadow"
                    : "bg-white/75 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative min-w-[260px] flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student, Reg No, Receipt, UTR..."
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-white/85 dark:bg-slate-900 border border-[#4B5320]/25 text-xs"
            />
          </div>
        </div>

        {/* Secondary Filter Row: Purpose, Shift, Date Range */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#4B5320]/15 text-xs">
          <select
            value={purposeFilter}
            onChange={(e) => setPurposeFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-white/85 dark:bg-slate-900 border border-[#4B5320]/25 font-semibold"
          >
            <option value="ALL">All Purposes</option>
            <option value="Library Fee">Library Fee</option>
            <option value="Admission">Admission</option>
            <option value="Renewal">Renewal</option>
            <option value="Hostel">Hostel Rent</option>
            <option value="Fine">Fine</option>
            <option value="Other">Other</option>
          </select>

          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-white/85 dark:bg-slate-900 border border-[#4B5320]/25 font-semibold"
          >
            <option value="ALL">All Study Shifts</option>
            {data.shifts.map((sh) => (
              <option key={sh.id} value={String(sh.id)}>
                {sh.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#4B5320]" />
            <span className="text-slate-500 font-medium">From:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2.5 py-1 rounded-lg bg-white/85 dark:bg-slate-900 border border-[#4B5320]/25 text-xs"
            />
            <span className="text-slate-500 font-medium">To:</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2.5 py-1 rounded-lg bg-white/85 dark:bg-slate-900 border border-[#4B5320]/25 text-xs"
            />
            {(dateFrom ||
              dateTo ||
              statusFilter !== "ALL" ||
              purposeFilter !== "ALL" ||
              shiftFilter !== "ALL") && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("ALL");
                  setPurposeFilter("ALL");
                  setShiftFilter("ALL");
                  setDateFrom("");
                  setDateTo("");
                  setSearchQuery("");
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px] font-bold"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* PAYMENT HISTORY TABLE */}
      <div className="app-surface-elevated rounded-3xl p-6 overflow-hidden">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Payment History & QR Invoice Ledger ({filteredPayments.length}{" "}
            Records)
          </h3>
          <span className="text-xs text-slate-500">
            Click &quot;View QR&quot; to open the styled QR card or &quot;Mark Paid&quot; to verify
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#4B5320]/20 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-3">Date</th>
                <th className="py-3.5 px-3">Student</th>
                <th className="py-3.5 px-3">Amount</th>
                <th className="py-3.5 px-3">Purpose & Period</th>
                <th className="py-3.5 px-3">Mode / UTR</th>
                <th className="py-3.5 px-3">Status</th>
                <th className="py-3.5 px-3">Receipt / Invoice</th>
                <th className="py-3.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#4B5320]/10 text-xs">
              {filteredPayments.map((inv) => {
                const stu = data.students.find((s) => s.id === inv.studentId);
                const seat = data.seats.find((se) => se.id === stu?.seatId);
                const shift = data.shifts.find((sh) => sh.id === stu?.shiftId);

                return (
                  <tr
                    key={inv.id}
                    className="hover:bg-white/40 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3.5 px-3 font-mono-code text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {inv.paidAt || inv.dueDate}
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {stu?.name || "Scholar"}
                      </div>
                      <div className="text-[11px] font-mono-code text-[#4B5320] dark:text-lime-300">
                        {stu?.regNo} • Seat {seat?.seatNumber || "-"}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 font-mono-code font-extrabold text-sm text-slate-900 dark:text-white">
                      ₹{inv.amount.toLocaleString("en-IN")}
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {inv.purpose || "Library Fee"}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {inv.period || inv.billingCycle}
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-bold text-slate-700 dark:text-slate-300">
                        {inv.mode}
                      </div>
                      <div className="text-[10px] font-mono-code text-slate-500 truncate max-w-[120px]">
                        {inv.utr || inv.qrRef}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {inv.status === "Paid" ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                          🟢 PAID
                        </span>
                      ) : inv.status === "Pending" ? (
                        <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                          🟡 PENDING
                        </span>
                      ) : inv.status === "Overdue" ? (
                        <span className="px-2.5 py-1 rounded-full bg-red-500/15 text-red-800 dark:text-red-300 text-[10px] font-bold">
                          🔴 OVERDUE
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-slate-500/15 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
                          ⚪ REFUNDED
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-3 font-mono-code font-bold text-[#3B4219] dark:text-lime-300">
                      {inv.receiptNo}
                    </td>

                    <td className="py-3.5 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* View QR Card (shows active QR or grayed-out PAID stamp QR) */}
                        <button
                          onClick={() => setInspectQrPayment(inv)}
                          className="px-2.5 py-1.5 rounded-xl app-surface text-[#4B5320] dark:text-lime-300 font-bold text-[11px] flex items-center gap-1 hover:bg-white transition"
                          title="View UPI QR Card"
                        >
                          <QrCode className="w-3.5 h-3.5" /> View QR
                        </button>

                        {inv.status !== "Paid" && inv.status !== "Refunded" && (
                          <>
                            <button
                              onClick={() => setMarkPaidTarget(inv)}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1 shadow-sm transition"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Mark Paid
                            </button>
                            <button
                              onClick={() => handleSendDueReminder(inv)}
                              title="Send Fee Due Reminder"
                              className="p-1.5 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500 hover:text-white transition"
                            >
                              <BellRing className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}

                        <button
                          onClick={() => openReceiptModalForPayment(inv)}
                          title="View / Download Official Receipt"
                          className="px-2.5 py-1.5 rounded-xl bg-[#3B4219]/15 text-[#3B4219] dark:text-lime-300 font-bold text-[11px] flex items-center gap-1 hover:bg-[#3B4219] hover:text-white transition"
                        >
                          <Download className="w-3.5 h-3.5" /> Receipt
                        </button>

                        {inv.status === "Paid" && role === "SUPER_ADMIN" && (
                          <button
                            onClick={() => handleRefundPayment(inv)}
                            title="Record manual refund"
                            className="p-1.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-red-500 hover:text-white transition"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: Receive Payment (Generate Single UPI QR) */}
      <ReceivePaymentModal
        isOpen={showReceiveModal}
        onClose={() => setShowReceiveModal(false)}
        data={data}
        preselectedStudent={receiveTargetStudent}
        role={role}
        byUser={byUser}
        onRefresh={onRefresh}
        onOpenMarkPaidModal={(pay) => {
          setShowReceiveModal(false);
          setMarkPaidTarget(pay);
        }}
        onOpenReceiptModal={(pay) => {
          setShowReceiveModal(false);
          openReceiptModalForPayment(pay);
        }}
        notify={notify}
      />

      {/* Modal 2: Inspect Individual Payment QR Card */}
      <AnimatePresence>
        {inspectQrPayment && (
          <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="max-w-md w-full my-auto relative">
              <button
                onClick={() => setInspectQrPayment(null)}
                className="absolute -top-3 -right-3 z-10 p-2 rounded-full bg-slate-900 text-white shadow-lg"
              >
                <X className="w-4 h-4" />
              </button>
              <PaymentQRCard
                payment={
                  data.payments.find((p) => p.id === inspectQrPayment.id) ||
                  inspectQrPayment
                }
                student={
                  data.students.find(
                    (s) => s.id === inspectQrPayment.studentId
                  ) || data.students[0]
                }
                settings={data.paymentSettings}
                isAdminOrStaff={role === "SUPER_ADMIN" || role === "CO_ADMIN"}
                onMarkAsPaidClick={(pay) => {
                  setInspectQrPayment(null);
                  setMarkPaidTarget(pay);
                }}
                onDownloadReceiptClick={(pay) => {
                  setInspectQrPayment(null);
                  openReceiptModalForPayment(pay);
                }}
                notify={notify}
              />
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal 3: Mark as Paid Verification Modal */}
      <MarkPaidModal
        payment={markPaidTarget}
        onClose={() => setMarkPaidTarget(null)}
        data={data}
        role={role}
        byUser={byUser}
        onRefresh={onRefresh}
        onSuccessOpenReceipt={(settled) => {
          openReceiptModalForPayment(settled);
        }}
        notify={notify}
      />

      {/* Modal 4: Official Receipt PDF Preview & WhatsApp Share Modal */}
      <ReceiptPDFModal
        data={receiptPreviewData}
        onClose={() => setReceiptPreviewData(null)}
        notify={notify}
      />
    </div>
  );
}
