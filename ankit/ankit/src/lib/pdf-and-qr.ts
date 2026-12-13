import QRCode from "qrcode";
import { jsPDF } from "jspdf";

export interface StudentCardData {
  regNo: string;
  name: string;
  fatherName: string;
  mobile: string;
  email: string;
  examTarget?: string | null;
  shiftName: string;
  shiftTiming: string;
  seatNumber: string;
  hostelBed?: string | null;
  feeStatus: string;
  joinDate: string;
  expiryDate: string;
}

export interface ReceiptPdfData {
  receiptNo: string;
  studentName: string;
  regNo: string;
  mobile: string;
  billingCycle: string;
  libraryComponent: number;
  hostelComponent: number;
  totalAmount: number;
  mode: string;
  status: string;
  qrRef: string;
  paidAt: string;
  seatNumber: string;
  shiftName: string;
}

export async function generateCrystalQrDataUrl(
  payload: string,
  darkColor = "#006064"
): Promise<string> {
  try {
    return await QRCode.toDataURL(payload, {
      width: 320,
      margin: 2,
      color: {
        dark: darkColor,
        light: "#FFFFFF",
      },
      errorCorrectionLevel: "M",
    });
  } catch (err) {
    console.error("QR generation failed:", err);
    return "";
  }
}

export function buildUpiPaymentUri(params: {
  studentName: string;
  regNo: string;
  amount: number;
  receiptNo: string;
}): string {
  const { studentName, regNo, amount, receiptNo } = params;
  const note = encodeURIComponent(
    `CrystalDesk Fee ${regNo} ${receiptNo} ${studentName}`
  );
  return `upi://pay?pa=crystaldesk.sanctuary@icici&pn=CrystalDesk%20Library%20%26%20Residency&am=${amount.toFixed(
    2
  )}&cu=INR&tn=${note}&tr=${receiptNo}`;
}

export function buildStudentIdQrPayload(data: StudentCardData): string {
  return JSON.stringify({
    type: "CRYSTALDESK_STUDENT_ID",
    regNo: data.regNo,
    name: data.name,
    shift: data.shiftName,
    seat: data.seatNumber,
    hostelBed: data.hostelBed || "Day Scholar",
    feeStatus: data.feeStatus,
    validTill: data.expiryDate,
  });
}

export async function downloadPrintableA6IdCardPdf(data: StudentCardData) {
  // A6 dimensions in mm: 105 x 148
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [105, 148],
  });

  // Soft crystal aqua background
  doc.setFillColor(224, 247, 250);
  doc.rect(0, 0, 105, 148, "F");

  // Top Deep Aqua Header Banner
  doc.setFillColor(0, 131, 143);
  doc.rect(0, 0, 105, 28, "F");

  // Accent Teal strip
  doc.setFillColor(0, 105, 92);
  doc.rect(0, 26, 105, 3, "F");

  // Brand Title
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("CRYSTALDESK SANCTUARY", 52.5, 11, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text("PRIVATE STUDY LIBRARY & EXECUTIVE RESIDENCY", 52.5, 17, {
    align: "center",
  });
  doc.text("OFFICIAL SCHOLAR IDENTITY PASS (A6)", 52.5, 22.5, {
    align: "center",
  });

  // Main White Card Body
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(7, 33, 91, 102, 4, 4, "F");

  // Reg No Badge
  doc.setFillColor(224, 242, 241);
  doc.roundedRect(13, 38, 79, 10, 2, 2, "F");
  doc.setTextColor(0, 105, 92);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(`REG NO: ${data.regNo}`, 52.5, 44.5, { align: "center" });

  // Student Details
  doc.setTextColor(26, 32, 44);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text(data.name.toUpperCase(), 52.5, 55, { align: "center" });

  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(74, 85, 104);
  doc.text(
    `Target: ${data.examTarget || "Competitive Exams"}  |  Mob: +91 ${data.mobile}`,
    52.5,
    60.5,
    { align: "center" }
  );

  // Divider line
  doc.setDrawColor(178, 235, 242);
  doc.setLineWidth(0.4);
  doc.line(13, 64, 92, 64);

  // Info Grid
  const rows = [
    ["Assigned Seat:", `${data.seatNumber}`],
    ["Shift & Timing:", `${data.shiftName} (${data.shiftTiming})`],
    ["Hostel Bed:", `${data.hostelBed || "Library Day Scholar"}`],
    ["Fee Status:", `${data.feeStatus.toUpperCase()}`],
    ["Valid Until:", `${data.expiryDate}`],
  ];

  let yPos = 70;
  rows.forEach(([label, val]) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(0, 131, 143);
    doc.text(label, 14, yPos);

    doc.setFont("helvetica", "bold");
    doc.setTextColor(26, 32, 44);
    doc.text(String(val).slice(0, 32), 43, yPos);
    yPos += 6.2;
  });

  // Generate QR and embed
  const qrDataUrl = await generateCrystalQrDataUrl(
    buildStudentIdQrPayload(data),
    "#006064"
  );
  if (qrDataUrl) {
    doc.addImage(qrDataUrl, "PNG", 36.5, 100, 32, 32);
  }

  // Footer
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(0, 105, 92);
  doc.text(
    "Scan QR at Reception Entry Gate for Instant Biometric/QR Attendance Check-In",
    52.5,
    141,
    { align: "center" }
  );

  doc.save(`CrystalDesk-ID-${data.regNo}.pdf`);
}

export async function downloadOfficialReceiptPdf(data: ReceiptPdfData) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  // Top Header
  doc.setFillColor(0, 131, 143);
  doc.rect(0, 0, 210, 42, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("CRYSTALDESK STUDY SANCTUARY & RESIDENCY", 16, 19);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(
    "Plot 18, Knowledge Crystal Enclave, Rajendra Nagar | GSTIN: 07AABCC8841M1Z5",
    16,
    27
  );
  doc.text(
    "Helpline: +91 98110-44200 | Web: www.crystaldesksanctuary.in",
    16,
    33
  );

  // Receipt Title Box
  doc.setFillColor(224, 247, 250);
  doc.roundedRect(16, 50, 178, 22, 3, 3, "F");

  doc.setTextColor(0, 105, 92);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(`OFFICIAL FEE RECEIPT: ${data.receiptNo}`, 22, 60);

  doc.setFontSize(10);
  doc.setTextColor(26, 32, 44);
  doc.text(`Date: ${data.paidAt || new Date().toISOString().split("T")[0]}`, 22, 67);
  doc.text(`Payment Status: ${data.status.toUpperCase()}`, 135, 60);
  doc.text(`Payment Mode: ${data.mode}`, 135, 67);

  // Student Information Section
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(0, 131, 143);
  doc.text("SCHOLAR & ALLOTMENT DETAILS", 16, 84);

  doc.setDrawColor(128, 222, 234);
  doc.line(16, 87, 194, 87);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(26, 32, 44);
  doc.text(`Scholar Name: ${data.studentName}`, 16, 95);
  doc.text(`Registration No: ${data.regNo}`, 115, 95);
  doc.text(`Mobile Number: +91 ${data.mobile}`, 16, 103);
  doc.text(`Allotted Seat: ${data.seatNumber} (${data.shiftName})`, 115, 103);
  doc.text(`Billing Plan: ${data.billingCycle}`, 16, 111);
  doc.text(`UPI / Gateway Ref: ${data.qrRef}`, 115, 111);

  // Fee Breakdown Table
  doc.setFillColor(0, 105, 92);
  doc.rect(16, 122, 178, 10, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.text("DESCRIPTION OF CHARGES", 22, 128.5);
  doc.text("AMOUNT (INR)", 155, 128.5);

  doc.setTextColor(26, 32, 44);
  doc.setFont("helvetica", "normal");
  doc.rect(16, 132, 178, 12);
  doc.text(
    `1. Private Study Library Membership (${data.shiftName} - Seat ${data.seatNumber})`,
    22,
    139.5
  );
  doc.text(`Rs. ${data.libraryComponent.toLocaleString("en-IN")}.00`, 155, 139.5);

  doc.rect(16, 144, 178, 12);
  doc.text(
    `2. Executive Hostel Residency & Mess Charges (Combined Profile)`,
    22,
    151.5
  );
  doc.text(`Rs. ${data.hostelComponent.toLocaleString("en-IN")}.00`, 155, 151.5);

  doc.setFillColor(224, 247, 250);
  doc.rect(16, 156, 178, 14, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(0, 105, 92);
  doc.text("TOTAL AMOUNT SETTLED", 22, 165);
  doc.text(`Rs. ${data.totalAmount.toLocaleString("en-IN")}.00`, 155, 165);

  // Embed verification QR
  const verifyQr = await generateCrystalQrDataUrl(
    `CRYSTALDESK-RECEIPT|${data.receiptNo}|${data.regNo}|INR:${data.totalAmount}|${data.status}`,
    "#006064"
  );
  if (verifyQr) {
    doc.addImage(verifyQr, "PNG", 16, 180, 38, 38);
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(74, 85, 104);
  doc.text(
    "Digitally verified receipt generated by CrystalDesk SaaS Cloud.",
    60,
    194
  );
  doc.text(
    "Scan the QR code to verify payment authenticity & membership validity.",
    60,
    201
  );
  doc.text("Authorized Signatory — CrystalDesk Administration", 130, 215);

  doc.save(`CrystalDesk-Receipt-${data.receiptNo}.pdf`);
}

export function buildWhatsAppReceiptText(data: ReceiptPdfData): string {
  return (
    `*CRYSTALDESK LIBRARY & RESIDENCY — OFFICIAL FEE RECEIPT*\n` +
    `----------------------------------------\n` +
    `👤 *Scholar:* ${data.studentName} (${data.regNo})\n` +
    `🧾 *Receipt No:* ${data.receiptNo}\n` +
    `🪑 *Seat & Shift:* ${data.seatNumber} (${data.shiftName})\n` +
    `📚 *Library Fee:* ₹${data.libraryComponent.toLocaleString("en-IN")}\n` +
    `🏨 *Hostel & Mess:* ₹${data.hostelComponent.toLocaleString("en-IN")}\n` +
    `💳 *Total Amount:* *₹${data.totalAmount.toLocaleString("en-IN")}* (${data.status})\n` +
    `🔗 *UPI Ref:* ${data.qrRef}\n` +
    `📅 *Date:* ${data.paidAt || new Date().toISOString().split("T")[0]}\n` +
    `----------------------------------------\n` +
    `Thank you for studying at CrystalDesk Sanctuary! Keep shining.`
  );
}
