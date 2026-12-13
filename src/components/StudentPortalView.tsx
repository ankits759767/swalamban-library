"use client";

import Image from "next/image";

import PaymentQrPreview from "@/components/payment/PaymentQrPreview";
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  QrCode,
  Download,
  Clock,
  Armchair,
  BedDouble,
  Calendar,
  Bell,
  CheckCircle2,
  ScanLine,
  FileText,
  AlertTriangle,
  X,
  Copy,
  ExternalLink,
} from "lucide-react";
import {
  AppStateData,
  PaymentItem,
  UserRole,
} from "@/types/app";
import { apiFetch } from "@/lib/apiClient";
import {
  generateQrDataUrl,
  buildStudentIdQrPayload,
  downloadPrintableA6IdCardPdf,
} from "@/lib/pdf-and-qr";
import PaymentQRCard from "@/components/payment/PaymentQRCard";
import ReceiptPDFModal, {
  FullReceiptPayload,
  generateAndDownloadPaymentReceiptPDF,
} from "@/components/payment/ReceiptPDF";

interface Props {
  data: AppStateData;
  role: UserRole;
  loggedStudentId: number | null;
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

export default function StudentPortalView({
  data,
  role,
  loggedStudentId,
  onRefresh,
  notify,
}: Props) {
  const [selectedStudentId, setSelectedStudentId] = useState<number>(
    loggedStudentId || data.students[0]?.id || 1
  );
  const [idCardQrUrl, setIdCardQrUrl] = useState<string>("");

  // "Pay Now" UPI QR Modal
  const [payModalInvoice, setPayModalInvoice] = useState<PaymentItem | null>(
    null
  );
  const [receiptModalData, setReceiptModalData] =
    useState<FullReceiptPayload | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);

  const student =
    data.students.find((s) => s.id === selectedStudentId) || data.students[0];

  const shift = data.shifts.find((sh) => sh.id === student?.shiftId);
  const seat = data.seats.find((se) => se.id === student?.seatId);
  const hall = data.halls.find((h) => h.id === seat?.hallId);
  const hostelRoom = data.hostelRooms.find(
    (r) => r.id === student?.hostelRoomId
  );
  const hostelBed = data.hostelBeds.find((b) => b.id === student?.hostelBedId);

  const studentPayments = data.payments.filter(
    (p) => p.studentId === student?.id
  );
  const pendingInvoices = studentPayments.filter(
    (p) => p.status === "Pending" || p.status === "Overdue"
  );
  const totalPendingAmt = pendingInvoices.reduce((s, p) => s + p.amount, 0);
  const earliestDueDate =
    pendingInvoices.length > 0
      ? pendingInvoices[pendingInvoices.length - 1].dueDate
      : student?.expiryDate;

  const studentAttendance = data.attendance.filter(
    (a) => a.studentId === student?.id
  );
  const studentNotifications = data.notifications.filter(
    (n) => n.studentId === student?.id || n.studentId === null
  );

  // Compute days until expiry
  const daysRemaining = (() => {
    if (!student?.expiryDate) return 45;
    const diff =
      new Date(student.expiryDate).getTime() - new Date().getTime();
    return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  })();

  const isExpiringWithin7Days =
    daysRemaining <= 7 || student?.status === "Expiring Soon";

  useEffect(() => {
    if (student) {
      const payload = buildStudentIdQrPayload({
        regNo: student.regNo,
        name: student.name,
        fatherName: student.fatherName,
        mobile: student.mobile,
        email: student.email,
        examTarget: student.examTarget,
        shiftName: shift?.name || "Full Day",
        shiftTiming: shift
          ? `${shift.startTime} - ${shift.endTime}`
          : "06:00 AM - 10:00 PM",
        seatNumber: seat?.seatNumber || "A1",
        hostelBed: hostelBed?.bedNo || "Day Scholar",
        feeStatus: totalPendingAmt > 0 ? "Pending Due" : "Paid",
        joinDate: student.joinDate,
        expiryDate: student.expiryDate,
      });
      generateQrDataUrl(payload, "#3B4219").then(setIdCardQrUrl);
    }
  }, [student, shift, seat, hostelBed, totalPendingAmt]);

  const handleStudentClaimPaid = async (inv: PaymentItem) => {
    if (!student) return;
    const res = await apiFetch("/api/payment/create", {
      method: "POST",
      body: JSON.stringify({
        action: "student_claimed_paid",
        paymentId: inv.id,
        studentName: `${student.name} (${student.regNo})`,
        invoiceNo: inv.invoiceNo || inv.receiptNo,
      }),
    });
    if (res.ok) {
      await onRefresh();
      notify(
        `Payment notification sent for ${inv.invoiceNo || inv.receiptNo}! Admin will verify your UPI transfer shortly ✓`,
        "success"
      );
    }
  };

  const handleSelfCheckIn = async () => {
    if (!student) return;
    try {
      setCheckingIn(true);
      const res = await apiFetch("/api/attendance", {
        method: "POST",
        body: JSON.stringify({
          studentId: student.id,
          method: "Student App QR",
        }),
      });
      const json = await res.json();
      if (res.ok) {
        await onRefresh();
        notify(json.message, "success");
      }
    } finally {
      setCheckingIn(false);
    }
  };

  if (!student) return null;

  return (
    <div className="space-y-8">
      {/* Top Banner + Student Profile Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-[#4B5320] dark:text-lime-300">
            PERSONAL SCHOLAR PORTAL & MY FEES UPI QR
          </span>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
            Welcome back, {student.name} ({student.regNo})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {role !== "STUDENT" && (
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-slate-500">
                Preview Scholar:
              </span>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(Number(e.target.value))}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 font-bold"
              >
                {data.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.regNo} — {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            disabled={checkingIn}
            onClick={handleSelfCheckIn}
            className="btn-shine brand-gradient text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 shadow-lg"
          >
            <ScanLine className="w-4 h-4" />
            {checkingIn
              ? "Scanning Gate QR..."
              : "Scan Entry QR Check-In / Out"}
          </button>
        </div>
      </div>

      {/* Renewal Warning Banner if Expiring Soon */}
      {isExpiringWithin7Days && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0" />
            <div>
              <div className="text-sm font-bold text-amber-950 dark:text-amber-200">
                Membership Renewal Reminder — Expiring on {student.expiryDate}
              </div>
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Renew your {shift?.name} membership via UPI QR below to keep Seat{" "}
                {seat?.seatNumber || "A1"} reserved.
              </p>
            </div>
          </div>
          {pendingInvoices.length > 0 && (
            <button
              onClick={() => setPayModalInvoice(pendingInvoices[0])}
              className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold shadow"
            >
              Pay Renewal QR Now →
            </button>
          )}
        </div>
      )}

      {/* Main Grid: Left Digital Membership Card + Right My Fees & Seat Info */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Digital Scholar Membership Card with QR */}
        <div className="lg:col-span-4">
          <div className="rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border-2 border-[#4B5320]/35 shadow-2xl">
            <div className="brand-gradient p-6 text-white text-center">
              <div className="text-[10px] font-bold tracking-widest uppercase opacity-90">
                SWALAMBAN ACADEMY PASS
              </div>
              <div className="text-lg font-bold mt-0.5">
                DIGITAL SCHOLAR ID CARD
              </div>
              <div className="mt-1.5 inline-block px-3.5 py-0.5 rounded-full bg-white/20 text-xs font-mono-code font-bold">
                {student.regNo}
              </div>
            </div>

            <div className="p-6 text-center">
              <Image unoptimized width={120} height={120}
                src={student.photoUrl}
                alt={student.name}
                className="w-24 h-24 rounded-2xl object-cover mx-auto border-4 border-white dark:border-slate-800 shadow-lg -mt-14 bg-white"
              />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-3">
                {student.name}
              </h3>
              <p className="text-xs text-slate-500">
                {student.examTarget} • +91 {student.mobile}
              </p>

              <div className="my-4 p-3 rounded-2xl bg-rose-50/75 dark:bg-slate-800 border border-[#4B5320]/20 inline-block">
                {idCardQrUrl && (
                  <Image unoptimized width={120} height={120}
                    src={idCardQrUrl}
                    alt="My ID QR"
                    className="w-40 h-40 mx-auto rounded-xl bg-white p-1.5"
                  />
                )}
              </div>

              <button
                onClick={() => {
                  downloadPrintableA6IdCardPdf({
                    regNo: student.regNo,
                    name: student.name,
                    fatherName: student.fatherName,
                    mobile: student.mobile,
                    email: student.email,
                    examTarget: student.examTarget,
                    shiftName: shift?.name || "Full Day",
                    shiftTiming: shift
                      ? `${shift.startTime} - ${shift.endTime}`
                      : "06:00 AM - 10:00 PM",
                    seatNumber: seat?.seatNumber || "A1",
                    hostelBed: hostelBed?.bedNo || "Day Scholar",
                    feeStatus: totalPendingAmt > 0 ? "Pending Due" : "Paid",
                    joinDate: student.joinDate,
                    expiryDate: student.expiryDate,
                  });
                  notify("Downloaded your Printable A6 ID Card PDF!", "success");
                }}
                className="w-full py-3 rounded-xl bg-[#4B5320] hover:bg-[#3B4219] text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow"
              >
                <Download className="w-4 h-4" /> Download Printable A6 ID Card
                (PDF)
              </button>
            </div>
          </div>
        </div>

        {/* Right: My Seat + Shift + "My Fees" UPI QR Payment Center */}
        <div className="lg:col-span-8 space-y-6">
          {/* Top 3 Info Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="app-surface rounded-2xl p-5">
              <div className="flex items-center justify-between text-[#4B5320] mb-2">
                <span className="text-xs font-bold uppercase">
                  My Study Seat
                </span>
                <Armchair className="w-5 h-5" />
              </div>
              <div className="text-2xl font-bold font-mono-code text-slate-900 dark:text-white">
                Seat {seat?.seatNumber || "A1"}{" "}
                <span className="text-xs font-sans font-semibold px-2 py-0.5 rounded-full bg-rose-500/15 text-[#3B4219] dark:text-lime-300">
                  {seat?.type || "Cabin"}
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-1 truncate">
                {hall?.name || "Hall A — AC Study Hall"}
              </div>
            </div>

            <div className="app-surface rounded-2xl p-5">
              <div className="flex items-center justify-between text-[#3B4219] dark:text-lime-300 mb-2">
                <span className="text-xs font-bold uppercase">
                  My Shift & Timing
                </span>
                <Clock className="w-5 h-5" />
              </div>
              <div className="text-base font-bold text-slate-900 dark:text-white truncate">
                {shift?.name || "Full Day Executive"}
              </div>
              <div className="text-xs font-mono-code text-slate-600 dark:text-slate-300 mt-1">
                {shift
                  ? `${shift.startTime} – ${shift.endTime}`
                  : "06:00 AM – 10:00 PM"}
              </div>
            </div>

            <div className="app-surface rounded-2xl p-5">
              <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 mb-2">
                <span className="text-xs font-bold uppercase">
                  Total Fee Due
                </span>
                <Calendar className="w-5 h-5" />
              </div>
              <div className="text-2xl font-extrabold font-mono-code text-slate-900 dark:text-white">
                ₹{totalPendingAmt.toLocaleString("en-IN")}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {totalPendingAmt > 0
                  ? `Due Date: ${earliestDueDate}`
                  : `Valid until ${student.expiryDate}`}
              </div>
            </div>
          </div>

          {/* Hostel Residency Banner */}
          <div className="app-surface rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#4B5320]/15 text-[#4B5320] flex items-center justify-center">
                <BedDouble className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {hostelBed
                    ? `Hostel Suite ${hostelRoom?.roomNo} • Bed ${hostelBed.bedNo} (${hostelRoom?.type})`
                    : "Library Day Scholar Membership"}
                </div>
                <div className="text-xs text-slate-500">
                  {hostelBed
                    ? `Mess Plan: ${student.foodPlan} • Security Deposit: ₹${(
                        student.securityDeposit || 0
                      ).toLocaleString("en-IN")}`
                    : "Direct UPI Receiver: " + data.paymentSettings.upi_id}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(data.paymentSettings.upi_id);
                notify(
                  `Copied Library UPI ID: ${data.paymentSettings.upi_id} ✓`,
                  "info"
                );
              }}
              className="px-3 py-1.5 rounded-xl app-surface text-xs font-bold text-[#4B5320] dark:text-lime-300 flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" /> {data.paymentSettings.upi_id}
            </button>
          </div>

          {/* "MY FEES" — PENDING INVOICES & PAYMENT HISTORY */}
          <div className="app-surface-elevated rounded-3xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  My Fees, Pending UPI QR Invoices & Official Receipts
                </h3>
                <p className="text-xs text-slate-500">
                  Click &quot;Pay Now&quot; on any pending invoice to open your pre-filled UPI QR code.
                </p>
              </div>
              {pendingInvoices.length > 0 ? (
                <button
                  onClick={() => setPayModalInvoice(pendingInvoices[0])}
                  className="btn-shine brand-gradient text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg"
                >
                  <QrCode className="w-4 h-4" /> Pay Pending ₹
                  {totalPendingAmt.toLocaleString("en-IN")} Now
                </button>
              ) : (
                <span className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> All Dues Settled
                </span>
              )}
            </div>

            <div className="space-y-3">
              {studentPayments.map((inv) => {
                const isPaid = inv.status === "Paid";
                return (
                  <div
                    key={inv.id}
                    className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-4 transition ${
                      isPaid
                        ? "bg-white/75 dark:bg-slate-900/75 border-[#4B5320]/20"
                        : "bg-amber-500/5 border-amber-500/40 shadow-sm"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-code font-bold text-sm text-slate-900 dark:text-white">
                          {inv.invoiceNo || inv.receiptNo}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isPaid
                              ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                              : inv.status === "Overdue"
                              ? "bg-red-500/15 text-red-800 dark:text-red-300"
                              : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          }`}
                        >
                          {isPaid ? `✓ PAID (${inv.receiptNo})` : inv.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 font-medium mt-0.5">
                        {inv.purpose || "Library Fee"} •{" "}
                        {inv.period || inv.billingCycle}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {isPaid
                          ? `Paid on ${inv.paidAt} via ${inv.mode} (UTR: ${
                              inv.utr || inv.qrRef
                            })`
                          : `Due Date: ${inv.dueDate} • Scan with GPay / PhonePe / Paytm`}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-code font-extrabold text-lg text-slate-900 dark:text-white">
                        ₹{inv.amount.toLocaleString("en-IN")}
                      </span>

                      {!isPaid ? (
                        <button
                          onClick={() => setPayModalInvoice(inv)}
                          className="btn-shine brand-gradient text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow"
                        >
                          <QrCode className="w-3.5 h-3.5" /> Pay Now (UPI QR)
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => setPayModalInvoice(inv)}
                            className="px-3 py-2 rounded-xl app-surface text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                            title="View Locked PAID QR Stamp"
                          >
                            <QrCode className="w-3.5 h-3.5 text-emerald-600" />{" "}
                            QR Stamp
                          </button>
                          <button
                            onClick={() =>
                              setReceiptModalData({
                                payment: inv,
                                student,
                                seatNumber: seat?.seatNumber || "A1",
                                shiftName: shift?.name || "Full Day",
                                settings: data.paymentSettings,
                              })
                            }
                            className="px-3.5 py-2 rounded-xl bg-[#3B4219] text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-95 transition shadow-sm"
                          >
                            <FileText className="w-3.5 h-3.5" /> Receipt PDF
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Split: Attendance History + Personal Notifications */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="app-surface rounded-3xl p-5">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#4B5320]" /> My Attendance Log (
                {studentAttendance.length})
              </h4>
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {studentAttendance.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No attendance logs yet today. Click &quot;Scan Entry QR&quot;
                    above!
                  </p>
                ) : (
                  studentAttendance.map((att) => (
                    <div
                      key={att.id}
                      className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-[#4B5320]/15 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-800 dark:text-white">
                          {att.date} • Seat {att.seatNumber}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          In: {att.checkIn} | Out: {att.checkOut || "Active"}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                        {att.method}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="app-surface rounded-3xl p-5">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#4B5320]" /> Scholar Alerts &
                Reminders
              </h4>
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {studentNotifications.map((n) => (
                  <div
                    key={n.id}
                    className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-[#4B5320]/15 text-xs"
                  >
                    <div className="font-bold text-[#3B4219] dark:text-lime-300">
                      {n.title}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                      {n.message}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Student "Pay Now" UPI QR Modal */}
      <AnimatePresence>
        {payModalInvoice && (
          <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="max-w-md w-full my-auto relative">
              <button
                onClick={() => setPayModalInvoice(null)}
                className="absolute -top-3 -right-3 z-10 p-2 rounded-full bg-slate-900 text-white shadow-lg"
              >
                <X className="w-4 h-4" />
              </button>
              <PaymentQRCard
                payment={
                  data.payments.find((p) => p.id === payModalInvoice.id) ||
                  payModalInvoice
                }
                student={student}
                settings={data.paymentSettings}
                isAdminOrStaff={false}
                onDownloadReceiptClick={(pay) => {
                  setPayModalInvoice(null);
                  setReceiptModalData({
                    payment: pay,
                    student,
                    seatNumber: seat?.seatNumber || "A1",
                    shiftName: shift?.name || "Full Day",
                    settings: data.paymentSettings,
                  });
                }}
                onStudentClaimPaidClick={(pay) => {
                  handleStudentClaimPaid(pay);
                }}
                notify={notify}
              />
            </div>
          </div>
        )}
      </AnimatePresence>

      <PaymentQrPreview />

      {/* Receipt Preview Modal */}
      <ReceiptPDFModal
        data={receiptModalData}
        onClose={() => setReceiptModalData(null)}
        notify={notify}
      />
    </div>
  );
}
