"use client";

import Image from "next/image";

import Link from "next/link";
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  ShieldCheck,
  QrCode,
  Armchair,
  BedDouble,
  Clock,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Download,
  Share2,
  Upload,
  Phone,
  MapPin,
  CreditCard,
  Lock,
  FileText,
  UserCheck,
} from "lucide-react";
import {
  AppStateData,
  StudentItem,
  PaymentItem,
} from "@/types/app";
import { apiFetch } from "@/lib/apiClient";
import { PLACEHOLDER_UPI_ID } from "@/lib/paymentSettings";
import BrandLogo from "@/components/brand/BrandLogo";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";
import {
  generateQrDataUrl,
  buildUpiPaymentUri,
  buildStudentIdQrPayload,
  downloadPrintableA6IdCardPdf,
  downloadOfficialReceiptPdf,
  buildWhatsAppReceiptText,
} from "@/lib/pdf-and-qr";

interface Props {
  data: AppStateData;
  mode: "landing" | "admission";
  setMode: (m: "landing" | "admission" | "workspace") => void;
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
  onOpenAuthModal: () => void;
}

export default function LandingAndAdmissionView({
  data,
  mode,
  setMode,
  onRefresh,
  notify,
  onOpenAuthModal,
}: Props) {
  // 5-Step Online Admission Form State
  const [step, setStep] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);

  // Form fields
  const [fullName, setFullName] = useState("");
  const [fatherName, setFatherName] = useState("");
  const [examTarget, setExamTarget] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [idProofType, setIdProofType] = useState("Aadhaar Card");
  const [idProofNumber, setIdProofNumber] = useState("");

  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [wantsHostel, setWantsHostel] = useState(false);
  const [selectedHostelRoomId, setSelectedHostelRoomId] = useState<number | null>(
    null
  );
  const [selectedHostelBedId, setSelectedHostelBedId] = useState<number | null>(
    null
  );
  const [foodPlan, setFoodPlan] = useState("Full Mess (3 Meals + Evening Tea)");

  const [selectedShiftId, setSelectedShiftId] = useState<number>(
    data.shifts[2]?.id || data.shifts[0]?.id || 1
  );
  const [selectedHallId, setSelectedHallId] = useState<number>(
    data.seats.find((seat) => seat.status === "Available")?.hallId || data.halls[0]?.id || 1
  );
  const [selectedSeatId, setSelectedSeatId] = useState<number | null>(data.seats.find((seat) => seat.status === "Available")?.id ?? null);
  const [billingDuration, setBillingDuration] = useState<
    "Monthly" | "Quarterly" | "Half-Yearly"
  >("Monthly");

  const [paymentMode, setPaymentMode] = useState<"UPI QR" | "PhonePe">(
    "UPI QR"
  );
  const [utr, setUtr] = useState("");
  const [upiQrUrl, setUpiQrUrl] = useState<string>("");

  // Step 5 Confirmation Output
  const [admittedStudent, setAdmittedStudent] = useState<StudentItem | null>(
    null
  );
  const [admittedPayment, setAdmittedPayment] = useState<PaymentItem | null>(
    null
  );
  const [studentQrDataUrl, setStudentQrDataUrl] = useState<string>("");

  const currentShift =
    data.shifts.find((s) => s.id === selectedShiftId) || data.shifts[0];
  const currentSeat = data.seats.find((s) => s.id === selectedSeatId);
  const currentHostelRoom = data.hostelRooms.find(
    (r) => r.id === selectedHostelRoomId
  );
  const currentHostelBed = data.hostelBeds.find(
    (b) => b.id === selectedHostelBedId
  );

  const monthsMultiplier =
    billingDuration === "Half-Yearly"
      ? 6
      : billingDuration === "Quarterly"
      ? 3
      : 1;
  const discountRate =
    billingDuration === "Half-Yearly"
      ? 0.86
      : billingDuration === "Quarterly"
      ? 0.92
      : 1;

  const computedLibraryFee = Math.round(
    (currentShift?.price || 1500) * monthsMultiplier * discountRate
  );
  const computedHostelFee =
    wantsHostel && currentHostelRoom
      ? currentHostelRoom.rent * monthsMultiplier
      : 0;
  const computedDeposit = wantsHostel && currentHostelRoom ? 3000 : 0;
  const computedTotal =
    computedLibraryFee + computedHostelFee + computedDeposit;

  const receiverUpi = data.paymentSettings.upi_id;
  const receiverName = data.paymentSettings.display_name;
  const upiConfigured = receiverUpi !== PLACEHOLDER_UPI_ID;

  // Generate dynamic UPI QR when entering Step 4
  useEffect(() => {
    if (step === 4 && upiConfigured) {
      const uri = buildUpiPaymentUri({
        upiId: receiverUpi,
        payeeName: receiverName,
        studentName: fullName || "New Scholar",
        regNo: "NEW",
        amount: computedTotal,
        receiptNo: `ADM-${Date.now().toString().slice(-5)}`,
      });
      generateQrDataUrl(uri, "#3B4219").then(setUpiQrUrl);
    }
  }, [step, fullName, computedTotal, upiConfigured, receiverUpi, receiverName]);

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 300_000) { notify("Choose a PNG/JPEG photo under 300 KB.", "error"); return; }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotoUrl(reader.result);
        notify("Passport photo uploaded and cropped!", "success");
      }
    };
    reader.readAsDataURL(file);
  };

  const validateAndAdvance = (nextStep: number) => {
    if (step === 1 && nextStep > 1) {
      if (!fullName.trim() || !fatherName.trim()) {
        notify(
          "Please enter both Scholar Full Name and Father's Name.",
          "error"
        );
        return;
      }
      if (!idProofNumber.trim()) {
        notify("Please enter your ID proof reference number.", "error");
        return;
      }
    }
    if (step === 2 && nextStep > 2) {
      const cleanMobile = mobile.replace(/\D/g, "");
      if (cleanMobile.length !== 10) {
        notify("Please enter a valid 10-digit Indian mobile number.", "error");
        return;
      }
      if (!email.includes("@") || !email.includes(".")) {
        notify("Please enter a valid email address.", "error");
        return;
      }
      if (!address.trim()) {
        notify("Please enter your residential address.", "error");
        return;
      }
      if (wantsHostel && (!selectedHostelRoomId || !selectedHostelBedId)) {
        notify(
          "Please select an available Hostel Room and Bed, or toggle off Hostel Residency.",
          "error"
        );
        return;
      }
    }
    if (step === 3 && nextStep > 3) {
      if (!selectedShiftId || !selectedSeatId) {
        notify("Please select your preferred Shift and an Available Seat.", "error");
        return;
      }
    }
    setStep(nextStep);
  };

  const handleFinalSubmit = async () => {
    try {
      setSubmitting(true);
      const res = await apiFetch("/api/admissions", {
        method: "POST",
        body: JSON.stringify({
          name: fullName,
          fatherName,
          mobile: mobile.replace(/\D/g, ""),
          email,
          address,
          examTarget,
          photoUrl,
          idProofUrl: `${idProofType}: ${idProofNumber}`,
          idProofType,
          shiftId: selectedShiftId,
          seatId: selectedSeatId,
          hostelRoomId: wantsHostel ? selectedHostelRoomId : null,
          hostelBedId: wantsHostel ? selectedHostelBedId : null,
          foodPlan: wantsHostel ? foodPlan : "None",
          securityDeposit: computedDeposit,
          billingDuration,
          paymentMode,
          utr,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        notify(json.error || "Admission failed", "error");
        return;
      }

      const stu: StudentItem = json.student;
      const pay: PaymentItem = json.payment;
      setAdmittedStudent(stu);
      setAdmittedPayment(pay);

      const qrPayload = buildStudentIdQrPayload({
        regNo: stu.regNo,
        name: stu.name,
        fatherName: stu.fatherName,
        mobile: stu.mobile,
        email: stu.email,
        examTarget: stu.examTarget,
        shiftName: currentShift?.name || "Full Day",
        shiftTiming: `${currentShift?.startTime || "06:00 AM"} - ${
          currentShift?.endTime || "10:00 PM"
        }`,
        seatNumber: currentSeat?.seatNumber || "A1",
        hostelBed: currentHostelBed?.bedNo || "Day Scholar",
        feeStatus: pay.status,
        joinDate: stu.joinDate,
        expiryDate: stu.expiryDate,
      });

      const qrImg = await generateQrDataUrl(qrPayload, "#3B4219");
      setStudentQrDataUrl(qrImg);

      await onRefresh();
      setStep(5);
      notify(
        `Admission saved! Registration No: ${stu.regNo}. Your seat is reserved for 30 minutes pending verification.`,
        "success"
      );
    } catch {
      notify("Network error submitting admission.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === "admission") {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-semibold bg-[#4B5320]/15 text-[#3B4219] border border-[#4B5320]/25 mb-2">
              <Sparkles className="w-3.5 h-3.5" /> INSTANT QR ADMISSION PORTAL
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Online Scholar Admission & Seat Booking
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Complete 5 quick steps to lock your study cabin, optional hostel bed, and receive your instant QR ID card.
            </p>
          </div>
          <button
            onClick={() => setMode("landing")}
            className="px-4 py-2.5 rounded-xl app-surface text-sm font-semibold text-[#4B5320] dark:text-lime-300 hover:bg-white/90 transition flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Overview
          </button>
        </div>

        {/* 5-Step Progress Indicator */}
        <div className="app-surface rounded-2xl p-4 sm:p-6 mb-8">
          <div className="grid grid-cols-5 gap-2">
            {[
              { num: 1, label: "1. Personal" },
              { num: 2, label: "2. Contact & Hostel" },
              { num: 3, label: "3. Shift & Seat" },
              { num: 4, label: "4. UPI Payment" },
              { num: 5, label: "5. QR ID Card" },
            ].map((item) => {
              const active = step === item.num;
              const done = step > item.num;
              return (
                <div
                  key={item.num}
                  className={`flex flex-col sm:flex-row items-center gap-2 p-2.5 rounded-xl transition ${
                    active
                      ? "brand-gradient text-white shadow-md"
                      : done
                      ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30"
                      : "bg-white/50 dark:bg-slate-800/50 text-slate-500"
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      active
                        ? "bg-white text-[#4B5320]"
                        : done
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {done ? "✓" : item.num}
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-center sm:text-left truncate">
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Step Content Container */}
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="app-surface-elevated rounded-3xl p-6 sm:p-8"
            >
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1">
                Step 1: Scholar Personal & Identity Details
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
                Enter your full legal name and upload/select your scholar photograph & ID verification proof.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Scholar Full Name *
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g.,Vikramaditya Kulkarni"
                    className="w-full px-4 py-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-[#4B5320]/30 focus:outline-none focus:ring-2 focus:ring-[#4B5320] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Father&apos;s / Guardian&apos;s Name *
                  </label>
                  <input
                    type="text"
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    placeholder="e.g., Rajesh Kulkarni"
                    className="w-full px-4 py-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-[#4B5320]/30 focus:outline-none focus:ring-2 focus:ring-[#4B5320] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Target Competitive Exam (Optional)
                  </label>
                  <select
                    value={examTarget}
                    onChange={(e) => setExamTarget(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-[#4B5320]/30 focus:outline-none focus:ring-2 focus:ring-[#4B5320] text-sm"
                  >
                    <option value="">Select (optional)</option>
                    <option value="Defence (Army / Navy / Air Force)">
                      Defence (Army / Navy / Air Force)
                    </option>
                    <option value="Police / Paramilitary">
                      Police / Paramilitary
                    </option>
                    <option value="SSC / Railway / State Services">
                      SSC / Railway / State Services
                    </option>
                    <option value="UPSC Civil Services (IAS/IPS)">
                      UPSC Civil Services (IAS/IPS)
                    </option>
                    <option value="NEET PG / INI-CET Medical">
                      NEET PG / INI-CET Medical
                    </option>
                    <option value="CA Final / Chartered Accountancy">
                      CA Final / Chartered Accountancy
                    </option>
                    <option value="IIT JEE Advanced">IIT JEE Advanced</option>
                    <option value="GATE / PSU Engineering">
                      GATE / PSU Engineering
                    </option>
                    <option value="RBI Grade B / CAT Management">
                      RBI Grade B / CAT Management
                    </option>
                    <option value="State Judiciary / PCS">
                      State Judiciary / PCS
                    </option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                      ID Proof Type *
                    </label>
                    <select
                      value={idProofType}
                      onChange={(e) => setIdProofType(e.target.value)}
                      className="w-full px-3 py-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-[#4B5320]/30 text-sm"
                    >
                      <option value="Aadhaar Card">Aadhaar Card</option>
                      <option value="College ID Card">College ID Card</option>
                      <option value="PAN Card">PAN Card</option>
                      <option value="Passport">Passport</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                      ID Document No *
                    </label>
                    <input
                      type="text"
                      value={idProofNumber}
                      onChange={(e) => setIdProofNumber(e.target.value)}
                      placeholder="XXXX-XXXX-8841"
                      className="w-full px-3 py-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-[#4B5320]/30 text-sm font-mono-code"
                    />
                  </div>
                </div>
              </div>

              {/* Photo Upload + Preset Selector */}
              <div className="mt-6 p-4 rounded-2xl bg-rose-50/70 dark:bg-slate-800/60 border border-[#4B5320]/20 flex flex-col sm:flex-row items-center gap-5">
                <Image unoptimized width={120} height={120}
                  src={photoUrl || "/avatar-placeholder.svg"}
                  alt="Scholar Preview"
                  className="w-20 h-20 rounded-2xl object-cover border-2 border-[#4B5320] shadow-md"
                />
                <div className="flex-1">
                  <div className="text-sm font-bold text-slate-800 dark:text-white mb-1">
                    Scholar Passport Photograph & KYC Upload
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mb-3">
                    Upload a clear passport-size photo from your device for your printable ID card (optional).
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4B5320] text-white text-xs font-semibold hover:bg-[#3B4219] transition">
                      <Upload className="w-3.5 h-3.5" /> Upload Photo / ID
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex justify-end">
                <button
                  onClick={() => validateAndAdvance(2)}
                  className="btn-shine brand-gradient text-white px-6 py-3 rounded-xl font-semibold text-sm flex items-center gap-2 shadow-lg"
                >
                  Continue to Contact & Hostel <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="app-surface-elevated rounded-3xl p-6 sm:p-8"
            >
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1">
                Step 2: Contact Details & Optional Hostel Residency
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
                Provide your 10-digit WhatsApp mobile number and email for QR and receipt downloads after staff verification.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    10-Digit Mobile / WhatsApp Number *
                  </label>
                  <input
                    type="tel"
                    maxLength={10}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-4 py-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-[#4B5320]/30 text-sm font-mono-code"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="scholar@example.com"
                    className="w-full px-4 py-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-[#4B5320]/30 text-sm"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Permanent / Local Address *
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House No, Street, Sector / Enclave, City & PIN"
                    className="w-full px-4 py-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-[#4B5320]/30 text-sm"
                  />
                </div>
              </div>

              {/* Optional Hostel Residency Add-on */}
              <div className="mt-6 p-5 rounded-2xl bg-white/75 dark:bg-slate-800/75 border border-[#4B5320]/30">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#4B5320]/15 text-[#4B5320] flex items-center justify-center">
                      <BedDouble className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Include Executive Hostel Accommodation (Combined Billing)
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Allot an AC/Non-AC residency bed + nutritious scholar mess plan in a single unified profile.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !wantsHostel;
                      setWantsHostel(next);
                      if (next && !selectedHostelBedId) {
                        const availBed = data.hostelBeds.find(
                          (b) => b.status === "Available"
                        );
                        if (availBed) {
                          setSelectedHostelBedId(availBed.id);
                          setSelectedHostelRoomId(availBed.roomId);
                        }
                      }
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                      wantsHostel
                        ? "bg-[#4B5320] text-white"
                        : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {wantsHostel ? "✓ Hostel Included" : "+ Add Hostel Bed"}
                  </button>
                </div>

                {wantsHostel && (
                  <div className="mt-4 pt-4 border-t border-[#4B5320]/20 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Select Available Hostel Bed
                      </label>
                      <select
                        value={selectedHostelBedId || ""}
                        onChange={(e) => {
                          const bId = Number(e.target.value);
                          setSelectedHostelBedId(bId);
                          const bedObj = data.hostelBeds.find((b) => b.id === bId);
                          if (bedObj) setSelectedHostelRoomId(bedObj.roomId);
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-sm"
                      >
                        {data.hostelBeds
                          .filter((b) => b.status === "Available")
                          .map((bed) => {
                            const rm = data.hostelRooms.find(
                              (r) => r.id === bed.roomId
                            );
                            return (
                              <option key={bed.id} value={bed.id}>
                                Bed {bed.bedNo} — {rm?.type} (₹
                                {rm?.rent.toLocaleString("en-IN")}/mo)
                              </option>
                            );
                          })}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Scholar Mess / Food Plan
                      </label>
                      <select
                        value={foodPlan}
                        onChange={(e) => setFoodPlan(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-sm"
                      >
                        <option value="Full Mess (3 Meals + Evening Tea)">
                          Full Mess (3 Meals + Evening Tea)
                        </option>
                        <option value="Breakfast + Dinner Plan">
                          Breakfast + Dinner Plan
                        </option>
                        <option value="Room Only (Self Dining)">
                          Room Only (Self Dining)
                        </option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-8 flex justify-between">
                <button
                  onClick={() => setStep(1)}
                  className="px-5 py-3 rounded-xl app-surface text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2"
                >
                  <ArrowLeft className="w-4 h-4" /> Previous
                </button>
                <button
                  onClick={() => validateAndAdvance(3)}
                  className="btn-shine brand-gradient text-white px-6 py-3 rounded-xl font-semibold text-sm flex items-center gap-2 shadow-lg"
                >
                  Select Shift & Study Seat <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="app-surface-elevated rounded-3xl p-6 sm:p-8"
            >
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1">
                Step 3: Choose Study Shift & Interactive Seat Selection
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
                Pick your preferred timing shift, billing duration, and click any green Available seat on the live floor map.
              </p>

              {/* Shift Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 mb-6">
                {data.shifts.map((shift) => {
                  const isSel = shift.id === selectedShiftId;
                  return (
                    <button
                      key={shift.id}
                      type="button"
                      onClick={() => setSelectedShiftId(shift.id)}
                      className={`text-left p-4 rounded-2xl border transition ${
                        isSel
                          ? "brand-gradient text-white border-transparent shadow-lg"
                          : "bg-white/80 dark:bg-slate-800/80 border-[#4B5320]/25 hover:border-[#4B5320]"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-sm">{shift.name}</span>
                        <span
                          className={`text-xs font-mono-code px-2 py-0.5 rounded-full ${
                            isSel
                              ? "bg-white/20 text-white"
                              : "bg-rose-100 dark:bg-slate-700 text-[#4B5320] dark:text-lime-300"
                          }`}
                        >
                          ₹{shift.price}/mo
                        </span>
                      </div>
                      <div
                        className={`text-xs flex items-center gap-1.5 ${
                          isSel
                            ? "text-lime-50"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" /> {shift.startTime} –{" "}
                        {shift.endTime}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Billing Cycle Selector */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-rose-50/75 dark:bg-slate-800/70 border border-[#4B5320]/20 mb-6">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#3B4219] dark:text-lime-300">
                    Membership Billing Cycle
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Save up to 14% when you opt for Quarterly or Half-Yearly scholar plans.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {(["Monthly", "Quarterly", "Half-Yearly"] as const).map(
                    (dur) => (
                      <button
                        key={dur}
                        type="button"
                        onClick={() => setBillingDuration(dur)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                          billingDuration === dur
                            ? "bg-[#4B5320] text-white shadow"
                            : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        {dur}
                        {dur === "Quarterly" && " (-8%)"}
                        {dur === "Half-Yearly" && " (-14%)"}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Hall Selector Tabs + Visual Seat Map */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  {data.halls.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setSelectedHallId(h.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                        selectedHallId === h.id
                          ? "bg-[#3B4219] text-white"
                          : "bg-white/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {h.name}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3 text-xs font-medium">
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>{" "}
                    Available
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>{" "}
                    Occupied
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>{" "}
                    Reserved
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5 p-4 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-[#4B5320]/20">
                {data.seats
                  .filter((s) => s.hallId === selectedHallId)
                  .map((seat) => {
                    const isAvail = seat.status === "Available";
                    const isPicked = seat.id === selectedSeatId;
                    return (
                      <button
                        key={seat.id}
                        type="button"
                        disabled={!isAvail}
                        onClick={() => setSelectedSeatId(seat.id)}
                        className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center justify-center ${
                          isPicked
                            ? "bg-[#4B5320] text-white border-[#3B4219] ring-2 ring-offset-2 ring-[#4B5320] scale-105 shadow-md"
                            : isAvail
                            ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-500/25"
                            : seat.status === "Occupied"
                            ? "bg-red-500/15 border-red-500/30 text-red-800 dark:text-red-300 opacity-60 cursor-not-allowed"
                            : "bg-amber-500/15 border-amber-500/30 text-amber-800 dark:text-amber-300 opacity-60 cursor-not-allowed"
                        }`}
                      >
                        <span className="font-mono-code font-bold text-xs">
                          {seat.seatNumber}
                        </span>
                        <span className="text-[10px] opacity-80">
                          {seat.type}
                        </span>
                      </button>
                    );
                  })}
              </div>

              <div className="mt-8 flex justify-between items-center">
                <button
                  onClick={() => setStep(2)}
                  className="px-5 py-3 rounded-xl app-surface text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2"
                >
                  <ArrowLeft className="w-4 h-4" /> Previous
                </button>
                <div className="text-right">
                  <button
                    onClick={() => validateAndAdvance(4)}
                    className="btn-shine brand-gradient text-white px-6 py-3 rounded-xl font-semibold text-sm flex items-center gap-2 shadow-lg"
                  >
                    Proceed to UPI QR Payment (₹
                    {computedTotal.toLocaleString("en-IN")}){" "}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="step4"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="app-surface-elevated rounded-3xl p-6 sm:p-8"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 mb-3">
                    <ShieldCheck className="w-4 h-4" /> SECURE FEE PAYMENT
                  </span>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                    Step 4: Scan & Pay via Dynamic UPI QR
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
                    Pay the amount below with any UPI app, then press Submit. Your seat is held for you and the academy confirms your payment.
                  </p>

                  {/* Summary Breakdown Card */}
                  <div className="p-5 rounded-2xl bg-white/80 dark:bg-slate-900/80 border border-[#4B5320]/25 space-y-3 mb-6">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-600 dark:text-slate-400">
                        Scholar Name & Target:
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {fullName} ({examTarget})
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-600 dark:text-slate-400">
                        Library Seat & Shift ({billingDuration}):
                      </span>
                      <span className="font-bold text-[#4B5320] dark:text-lime-300">
                        Seat {currentSeat?.seatNumber} • {currentShift?.name} — ₹
                        {computedLibraryFee.toLocaleString("en-IN")}
                      </span>
                    </div>
                    {wantsHostel && currentHostelRoom && (
                      <>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-600 dark:text-slate-400">
                            Hostel Bed ({currentHostelBed?.bedNo}) + {foodPlan}:
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            ₹{computedHostelFee.toLocaleString("en-IN")}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-600 dark:text-slate-400">
                            Refundable Hostel Security Deposit:
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            ₹{computedDeposit.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </>
                    )}
                    <div className="pt-3 border-t border-[#4B5320]/20 flex justify-between items-center">
                      <span className="text-base font-bold text-slate-900 dark:text-white">
                        Total Payable Amount
                      </span>
                      <span className="text-2xl font-bold font-mono-code text-[#3B4219] dark:text-lime-300">
                        ₹{computedTotal.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>

                  {/* Gateway Hooks */}
                  <div className="mb-6">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Select Payment Channel
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      {(["UPI QR", "PhonePe"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPaymentMode(m)}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition ${
                            paymentMode === m
                              ? "bg-[#4B5320] text-white border-transparent shadow"
                              : "bg-white/75 dark:bg-slate-800 border-[#4B5320]/25"
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mb-6">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      UPI Transaction ID (optional)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={utr}
                      onChange={(e) =>
                        setUtr(e.target.value.replace(/\D/g, "").slice(0, 12))
                      }
                      placeholder="12-digit number shown in your UPI app after paying"
                      className="w-full px-4 py-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-[#4B5320]/30 text-sm font-mono-code"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Helps the academy confirm your payment faster.
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <button
                      onClick={() => setStep(3)}
                      className="px-5 py-3 rounded-xl app-surface text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2"
                    >
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button
                      disabled={submitting}
                      onClick={handleFinalSubmit}
                      className="btn-shine brand-gradient text-white px-6 py-3.5 rounded-xl font-bold text-sm flex items-center gap-2 shadow-xl disabled:opacity-50"
                    >
                      {submitting ? "Submitting..." : "Submit Admission"}
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Dynamic UPI QR Scan Card */}
                <div className="lg:col-span-5">
                  <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-[#4B5320]/30 shadow-2xl text-center">
                    <div className="text-xs font-bold uppercase tracking-widest text-[#4B5320] mb-1">
                      UPI FEE PAYMENT QR
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white mb-4">
                      Scan with GPay / PhonePe / Paytm / BHIM
                    </div>
                    {!upiConfigured ? (
                      <div className="w-52 h-52 mx-auto rounded-2xl border border-dashed border-[#4B5320]/40 bg-rose-50 flex items-center justify-center p-4 text-xs text-slate-600">
                        Online payment is not set up yet. Please contact the academy to pay your fee.
                      </div>
                    ) : upiQrUrl ? (
                      <Image unoptimized width={120} height={120}
                        src={upiQrUrl}
                        alt="Dynamic UPI QR"
                        className="w-52 h-52 mx-auto rounded-2xl border border-[#4B5320]/30 p-2 bg-white shadow-inner"
                      />
                    ) : (
                      <div className="w-52 h-52 mx-auto rounded-2xl bg-rose-50 animate-pulse" />
                    )}
                    <div className="mt-4 font-mono-code text-lg font-bold text-[#3B4219] dark:text-lime-300">
                      ₹{computedTotal.toLocaleString("en-IN")}.00
                    </div>
                    {upiConfigured && (
                      <div className="text-xs text-slate-500 mt-1">
                        Pay to: {receiverUpi}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {step === 5 && admittedStudent && admittedPayment && (
            <motion.div
              key="step5"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="app-surface-elevated rounded-3xl p-6 sm:p-8"
            >
              <div className="text-center max-w-2xl mx-auto mb-8">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500 text-white flex items-center justify-center mx-auto mb-4 shadow-lg">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <span className="px-3.5 py-1 rounded-full text-xs font-mono-code font-bold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
                  REGISTRATION NO: {admittedStudent.regNo}
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-2">
                  Welcome to Swalamban Physical Academy, {admittedStudent.name}!
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  Your admission is received and your seat is reserved for 30 minutes. Fee status: {admittedPayment.status}. The academy will confirm your payment shortly. Keep your registration number safe and download your ID card or receipt below.
                </p>
              </div>

              {/* Digital A6 ID Card Preview */}
              <div className="max-w-md mx-auto rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border-2 border-[#4B5320]/40 shadow-2xl mb-8">
                <div className="brand-gradient p-5 text-white text-center">
                  <div className="text-xs font-bold tracking-widest uppercase opacity-90">
                    SWALAMBAN PHYSICAL ACADEMY
                  </div>
                  <div className="text-lg font-bold mt-0.5">
                    SCHOLAR IDENTITY PASS
                  </div>
                  <div className="mt-1 inline-block px-3 py-0.5 rounded-full bg-white/20 text-xs font-mono-code">
                    {admittedStudent.regNo}
                  </div>
                </div>
                <div className="p-6 text-center">
                  <Image unoptimized width={120} height={120}
                    src={admittedStudent.photoUrl}
                    alt={admittedStudent.name}
                    className="w-20 h-20 rounded-2xl object-cover mx-auto border-2 border-[#4B5320] shadow-md -mt-12 bg-white"
                  />
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-3">
                    {admittedStudent.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {admittedStudent.examTarget} • +91 {admittedStudent.mobile}
                  </p>

                  <div className="grid grid-cols-2 gap-2.5 my-4 text-left text-xs bg-rose-50/70 dark:bg-slate-800 p-3.5 rounded-2xl">
                    <div>
                      <span className="text-slate-500 block">Seat No:</span>
                      <span className="font-bold text-[#4B5320] dark:text-lime-300 font-mono-code">
                        {currentSeat?.seatNumber || "A1"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Shift:</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {currentShift?.name}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Hostel Bed:</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {currentHostelBed?.bedNo || "Day Scholar"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Valid Till:</span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {admittedStudent.expiryDate}
                      </span>
                    </div>
                  </div>

                  {studentQrDataUrl && (
                    <Image unoptimized width={120} height={120}
                      src={studentQrDataUrl}
                      alt="Student ID QR"
                      className="w-40 h-40 mx-auto rounded-xl border border-[#4B5320]/30 p-1.5 bg-white"
                    />
                  )}
                  <div className="text-[11px] text-slate-500 mt-2">
                    Scan at Entry Gate for Instant Attendance Check-In
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={() => {
                    downloadPrintableA6IdCardPdf({
                      regNo: admittedStudent.regNo,
                      name: admittedStudent.name,
                      fatherName: admittedStudent.fatherName,
                      mobile: admittedStudent.mobile,
                      email: admittedStudent.email,
                      examTarget: admittedStudent.examTarget,
                      shiftName: currentShift?.name || "Full Day",
                      shiftTiming: `${currentShift?.startTime} - ${currentShift?.endTime}`,
                      seatNumber: currentSeat?.seatNumber || "A1",
                      hostelBed: currentHostelBed?.bedNo || "Day Scholar",
                      feeStatus: admittedPayment.status,
                      joinDate: admittedStudent.joinDate,
                      expiryDate: admittedStudent.expiryDate,
                    });
                    notify("Printable A6 ID Card PDF downloaded!", "success");
                  }}
                  className="btn-shine brand-gradient text-white px-5 py-3 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 shadow-lg"
                >
                  <Download className="w-4 h-4" /> Download A6 ID Card (PDF)
                </button>

                <button
                  onClick={() => {
                    downloadOfficialReceiptPdf({
                      receiptNo: admittedPayment.receiptNo,
                      studentName: admittedStudent.name,
                      regNo: admittedStudent.regNo,
                      mobile: admittedStudent.mobile,
                      billingCycle: admittedPayment.billingCycle,
                      libraryComponent: admittedPayment.libraryComponent,
                      hostelComponent: admittedPayment.hostelComponent,
                      totalAmount: admittedPayment.amount,
                      mode: admittedPayment.mode,
                      status: admittedPayment.status,
                      qrRef: admittedPayment.qrRef,
                      academyName: data.paymentSettings.display_name,
                      address: data.paymentSettings.library_address,
                      phone: data.paymentSettings.library_phone,
                      paidAt:
                        admittedPayment.paidAt || admittedStudent.joinDate,
                      seatNumber: currentSeat?.seatNumber || "A1",
                      shiftName: currentShift?.name || "Full Day",
                    });
                    notify("Official Fee Receipt PDF downloaded!", "success");
                  }}
                  className="px-5 py-3 rounded-xl bg-[#3B4219] text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-lg hover:opacity-95 transition"
                >
                  <FileText className="w-4 h-4" /> Download Fee Receipt (PDF)
                </button>

                <button
                  onClick={() => {
                    const text = buildWhatsAppReceiptText({
                      receiptNo: admittedPayment.receiptNo,
                      studentName: admittedStudent.name,
                      regNo: admittedStudent.regNo,
                      mobile: admittedStudent.mobile,
                      billingCycle: admittedPayment.billingCycle,
                      libraryComponent: admittedPayment.libraryComponent,
                      hostelComponent: admittedPayment.hostelComponent,
                      totalAmount: admittedPayment.amount,
                      mode: admittedPayment.mode,
                      status: admittedPayment.status,
                      qrRef: admittedPayment.qrRef,
                      academyName: data.paymentSettings.display_name,
                      address: data.paymentSettings.library_address,
                      phone: data.paymentSettings.library_phone,
                      paidAt:
                        admittedPayment.paidAt || admittedStudent.joinDate,
                      seatNumber: currentSeat?.seatNumber || "A1",
                      shiftName: currentShift?.name || "Full Day",
                    });
                    navigator.clipboard?.writeText(text);
                    notify(
                      "WhatsApp confirmation text copied & queued for +91 " +
                        admittedStudent.mobile,
                      "success"
                    );
                  }}
                  className="px-5 py-3 rounded-xl app-surface text-xs sm:text-sm font-bold text-[#4B5320] dark:text-lime-300 flex items-center gap-2"
                >
                  <Share2 className="w-4 h-4" /> Send WhatsApp Confirmation
                </button>

                <button
                  onClick={() => setMode("workspace")}
                  className="px-5 py-3 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-bold flex items-center gap-2"
                >
                  Open Dashboard <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // PUBLIC LANDING PAGE ("landing" mode)
  return (
    <div className="space-y-16 pb-16">
      {/* HERO SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10">
        <div className="app-surface-elevated rounded-[28px] p-6 sm:p-10 lg:p-12 overflow-hidden relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#4B5320]/15 border border-[#4B5320]/30 text-[#3B4219] dark:text-lime-300 text-xs font-bold tracking-wide">
                <Sparkles className="w-4 h-4" /> STUDY LIBRARY & HOSTEL
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.15]">
                Study Seats,{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#4B5320] to-[#3B4219] dark:from-lime-200 dark:to-lime-400">
                  Online QR Admissions
                </span>{" "}
                & Hostel Residency.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                Choose your shift and seat, pay your fee by UPI QR and get your QR identity card, all online. Hostel rooms can be booked together with your seat.
              </p>

              {/* Live Occupancy Pills */}
              <div className="grid grid-cols-3 gap-3 max-w-lg">
                <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-[#4B5320]/25">
                  <div className="text-xl sm:text-2xl font-bold font-mono-code text-emerald-600 dark:text-emerald-400">
                    {data.stats.availableSeats} / {data.seats.length}
                  </div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Library Seats Open
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-[#4B5320]/25">
                  <div className="text-xl sm:text-2xl font-bold font-mono-code text-[#4B5320] dark:text-lime-300">
                    {data.stats.totalBeds - data.stats.occupiedBeds} Beds
                  </div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Hostel Beds Open
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-[#4B5320]/25">
                  <div className="text-xl sm:text-2xl font-bold font-mono-code text-[#3B4219] dark:text-lime-300">
                    {data.shifts.length} Shifts
                  </div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Study Shifts Available
                  </div>
                </div>
              </div>

              {/* CTA Buttons */}
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  onClick={() => {
                    setStep(1);
                    setMode("admission");
                  }}
                  className="btn-shine brand-gradient text-white px-7 py-4 rounded-2xl font-bold text-sm sm:text-base flex items-center gap-2.5 shadow-xl hover:scale-[1.01] transition"
                >
                  Apply Now — 5-Step Online Admission{" "}
                  <ArrowRight className="w-5 h-5" />
                </button>

                <button
                  onClick={() => setMode("workspace")}
                  className="px-6 py-4 rounded-2xl app-surface font-bold text-sm sm:text-base text-[#4B5320] dark:text-lime-300 hover:bg-white/90 transition flex items-center gap-2"
                >
                  Open Dashboard
                </button>
              </div>
            </div>

            {/* Hero Architectural Image Card */}
            <div className="lg:col-span-5">
              <div className="relative rounded-3xl overflow-hidden border-2 border-white/80 shadow-2xl group">
                <div className="w-full h-[360px] sm:h-[420px] bg-gradient-to-br from-[#6B7A2F] via-[#4B5320] to-[#2F3615] flex flex-col items-center justify-center text-center p-8 text-white">
                  <BrandLogo size={128} />
                  <h3 className="mt-6 text-2xl sm:text-3xl font-bold tracking-tight">
                    {BRAND_NAME}
                  </h3>
                  <p className="mt-1 text-sm text-lime-100">{BRAND_TAGLINE}</p>
                  <span className="mt-6 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold uppercase tracking-wider">
                    {data.stats.availableSeats} seats available now
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES BENTO GRID */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="text-xs font-bold uppercase tracking-widest text-[#4B5320] dark:text-lime-300">
            ONLINE SERVICES
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
            Admission, Seat Booking and Fee Payment in One Place
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: Armchair,
              title: "Visual Seat & Shift Matrix",
              desc: "Color-coded interactive seat maps across AC Cabins, Window Bays & Silent Zones with real-time per-shift availability.",
              badge: "Drag & Click Allotment",
            },
            {
              icon: QrCode,
              title: "3-in-1 Multi-Purpose QR",
              desc: "Single system for Printable A6 Student ID Cards, Gate Attendance Check-In/Out timestamps, and Dynamic UPI Fee QR.",
              badge: "Instant PDF & Scanner",
            },
            {
              icon: CreditCard,
              title: "Manual UPI Fee Verification",
              desc: "Dynamic amount-prefilled UPI QR per invoice, downloadable PDF receipts, and manual WhatsApp reminder sharing.",
              badge: "Pay by UPI",
            },
            {
              icon: BedDouble,
              title: "Hostel + Library Unified Billing",
              desc: "Manage Single/Double/Triple rooms, visual bed grids, roommate pairing, mess plans, and combined monthly invoices.",
              badge: "Integrated Residency",
            },
          ].map((feat, i) => (
            <div
              key={i}
              className="app-surface rounded-3xl p-6 hover:-translate-y-1 transition duration-300 flex flex-col justify-between"
            >
              <div>
                <div className="w-12 h-12 rounded-2xl brand-gradient text-white flex items-center justify-center mb-4 shadow-md">
                  <feat.icon className="w-6 h-6" />
                </div>
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#4B5320]/15 text-[#3B4219] dark:text-lime-300 mb-2">
                  {feat.badge}
                </span>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                  {feat.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {feat.desc}
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-[#4B5320]/15 flex items-center justify-between text-xs font-bold text-[#4B5320] dark:text-lime-300">
                <span>Available online</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SHIFT & MEMBERSHIP PRICING SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#4B5320] dark:text-lime-300">
              SAMPLE PLANS — OWNER CAN UPDATE
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
              Customizable Study Shifts & Hostel Residency Tiers
            </h2>
          </div>
          <button
            onClick={() => {
              setStep(1);
              setMode("admission");
            }}
            className="px-5 py-2.5 rounded-xl bg-[#4B5320] text-white text-xs sm:text-sm font-bold hover:bg-[#3B4219] transition"
          >
            Book Your Seat Online →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {data.shifts.map((shift, idx) => {
            const popular = idx === 2 || idx === 4;
            return (
              <div
                key={shift.id}
                className={`rounded-3xl p-5 flex flex-col justify-between transition ${
                  popular
                    ? "brand-gradient text-white shadow-xl scale-[1.02]"
                    : "app-surface text-slate-900 dark:text-white"
                }`}
              >
                <div>
                  {popular && (
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold uppercase tracking-wider mb-2">
                      Popular
                    </span>
                  )}
                  <h3 className="text-base font-bold">{shift.name}</h3>
                  <div
                    className={`text-xs mt-1 flex items-center gap-1 ${
                      popular
                        ? "text-lime-100"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" /> {shift.startTime} –{" "}
                    {shift.endTime}
                  </div>

                  <div className="my-4">
                    <span className="text-2xl font-bold font-mono-code">
                      ₹{shift.price.toLocaleString("en-IN")}
                    </span>
                    <span
                      className={`text-xs ${
                        popular ? "text-lime-100" : "text-slate-500"
                      }`}
                    >
                      {" "}
                      / month
                    </span>
                  </div>

                  <ul
                    className={`space-y-2 text-xs ${
                      popular
                        ? "text-lime-50"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <li className="flex items-center gap-1.5">
                      <Armchair className="w-3.5 h-3.5 shrink-0" /> Choose your
                      own seat
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 shrink-0" /> QR gate
                      attendance pass
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 shrink-0" /> Pay fees
                      by UPI QR
                    </li>
                  </ul>
                </div>

                <button
                  onClick={() => {
                    setSelectedShiftId(shift.id);
                    setStep(1);
                    setMode("admission");
                  }}
                  className={`mt-6 w-full py-2.5 rounded-xl text-xs font-bold transition ${
                    popular
                      ? "bg-white text-[#4B5320] hover:bg-rose-50"
                      : "bg-[#4B5320] text-white hover:bg-[#3B4219]"
                  }`}
                >
                  Select {shift.name}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* CONTACT & ROLE ACCESS FOOTER BANNER */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="app-surface-elevated rounded-3xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-3">
            <span className="text-xs font-bold uppercase tracking-widest text-[#4B5320] dark:text-lime-300">
              VISIT OR CONNECT WITH RECEPTION
            </span>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
              Swalamban Physical Academy
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Online admission, seat booking and fee payment are available any time.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
              {data.paymentSettings.library_address && (
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <MapPin className="w-4 h-4 text-[#4B5320] shrink-0" />
                  <span>{data.paymentSettings.library_address}</span>
                </div>
              )}
              {data.paymentSettings.library_phone && (
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <Phone className="w-4 h-4 text-[#4B5320] shrink-0" />
                  <span>{data.paymentSettings.library_phone}</span>
                </div>
              )}
              {!data.paymentSettings.library_address &&
                !data.paymentSettings.library_phone && (
                  <span className="text-slate-600 dark:text-slate-300">
                    For enquiries, please contact the academy reception.
                  </span>
                )}
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col gap-3">
            <button
              onClick={() => {
                setStep(1);
                setMode("admission");
              }}
              className="btn-shine brand-gradient text-white py-3.5 px-6 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg"
            >
              Start Online Admission Form <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={onOpenAuthModal}
              className="py-3.5 px-6 rounded-2xl app-surface text-sm font-bold text-slate-800 dark:text-white flex items-center justify-center gap-2"
            >
              <UserCheck className="w-4 h-4 text-[#4B5320]" /> Staff / Admin /
              Student Sign In
            </button>
            <Link
              href="/privacy"
              className="text-center text-xs font-semibold text-slate-600 hover:underline"
            >
              Privacy Policy
            </Link>
            <Link href="/downloads/swalamban-library-fixed.zip" className="text-center text-xs font-semibold text-slate-600 hover:underline">Download corrected project ZIP</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
