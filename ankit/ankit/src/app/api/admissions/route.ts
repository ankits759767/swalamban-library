/**
 * Security Purpose:
 * Public Online Admission & Public Catalog endpoint (`/api/admissions`).
 * - GET returns ONLY non-PII public catalog data (halls, shifts, seat statuses, room rates)
 *   so unauthenticated visitors never receive student records.
 * - POST validates CSRF token, enforces strict Zod `AdmissionSchema`, runs inside
 *   a PostgreSQL transaction, and writes an immutable entry to `audit_log`.
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  halls,
  feePlans,
  students,
  seats,
  hostelBeds,
  hostelRooms,
  shifts,
  payments,
  notifications,
  auditLog,
} from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { asc, eq } from "drizzle-orm";
import { ZodError } from "zod";
import { AdmissionSchema } from "@/lib/validation/schemas";
import { validateCsrfRequest } from "@/lib/auth/csrf";
import { extractRequestMeta } from "@/lib/auth/rbac";
import { logSafeError } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureDatabaseSeeded();
    const [allHalls, allShifts, allSeats, allFeePlans, allRooms, allBeds] =
      await Promise.all([
        db.select().from(halls).orderBy(asc(halls.id)),
        db.select().from(shifts).orderBy(asc(shifts.id)),
        db.select().from(seats).orderBy(asc(seats.id)),
        db.select().from(feePlans).orderBy(asc(feePlans.id)),
        db.select().from(hostelRooms).orderBy(asc(hostelRooms.id)),
        db.select().from(hostelBeds).orderBy(asc(hostelBeds.id)),
      ]);

    // Strip studentId from hostelBeds for public view
    const publicBeds = allBeds.map((b) => ({
      ...b,
      studentId: null,
    }));

    const availableSeats = allSeats.filter(
      (s) => s.status === "Available"
    ).length;
    const occupiedSeats = allSeats.filter(
      (s) => s.status === "Occupied"
    ).length;
    const reservedSeats = allSeats.filter(
      (s) => s.status === "Reserved"
    ).length;
    const maintenanceSeats = allSeats.filter(
      (s) => s.status === "Maintenance"
    ).length;
    const occupiedBeds = allBeds.filter((b) => b.status === "Occupied").length;

    return NextResponse.json({
      halls: allHalls,
      shifts: allShifts,
      seats: allSeats,
      students: [],
      feePlans: allFeePlans,
      payments: [],
      paymentSettings: {
        upi_id: "crystaldesk.sanctuary@icici",
        display_name: "CrystalDesk Study Sanctuary",
        bank_account_name: "CrystalDesk Private Library & Residency",
        bank_ifsc: "ICIC0000182",
        qr_color: "#00838F",
        qr_logo_url: "CD",
        razorpay_key_id: "",
        razorpay_key_secret: "",
        library_address:
          "Plot 18, Knowledge Crystal Enclave, Rajendra Nagar, New Delhi - 110060",
        library_phone: "+91 98110-44200",
      },
      paymentLogs: [],
      auditLogs: [],
      attendance: [],
      hostelRooms: allRooms,
      hostelBeds: publicBeds,
      notifications: [],
      users: [],
      stats: {
        totalStudents: occupiedSeats,
        activeSeats: allSeats.length - maintenanceSeats,
        occupiedSeats,
        reservedSeats,
        availableSeats,
        maintenanceSeats,
        todaysCollection: 0,
        totalRevenueCollected: 0,
        pendingFees: 0,
        expiringMemberships: 0,
        occupiedBeds,
        totalBeds: allBeds.length,
      },
      charts: {
        monthlyRevenue: [],
        admissionsTrend: [],
        seatOccupancy: [
          { label: "Occupied", value: occupiedSeats, color: "#EF4444" },
          { label: "Available", value: availableSeats, color: "#10B981" },
          { label: "Reserved", value: reservedSeats, color: "#F59E0B" },
          { label: "Maintenance", value: maintenanceSeats, color: "#94A3B8" },
        ],
      },
    });
  } catch (error) {
    logSafeError("GET /api/admissions", error);
    return NextResponse.json(
      { error: "Failed to load public catalog." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const { ip, userAgent } = extractRequestMeta(req);

  try {
    const csrf = validateCsrfRequest(req);
    if (!csrf.valid && csrf.response) {
      return csrf.response;
    }

    await ensureDatabaseSeeded();
    const rawBody: unknown = await req.json();
    const parsed = AdmissionSchema.parse(rawBody);

    const result = await db.transaction(async (tx) => {
      const allStudents = await tx.select().from(students);
      const nextNum = allStudents.length + 1;
      const regNo = `LIB2025-${String(nextNum).padStart(4, "0")}`;

      const today = new Date();
      const joinDate = today.toISOString().split("T")[0];

      const monthsToAdd =
        parsed.billingDuration === "Half-Yearly"
          ? 6
          : parsed.billingDuration === "Quarterly"
          ? 3
          : 1;
      const expiry = new Date(today);
      expiry.setMonth(expiry.getMonth() + monthsToAdd);
      const expiryDate = expiry.toISOString().split("T")[0];

      const parsedShiftId = parsed.shiftId ?? null;
      const parsedSeatId = parsed.seatId ?? null;
      const parsedHostelRoomId = parsed.hostelRoomId ?? null;
      const parsedHostelBedId = parsed.hostelBedId ?? null;

      const defaultPhoto =
        parsed.photoUrl && parsed.photoUrl.trim().length > 0
          ? parsed.photoUrl
          : "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=300&auto=format&fit=crop&q=80";

      const [newStudent] = await tx
        .insert(students)
        .values({
          regNo,
          name: parsed.name.trim(),
          fatherName: parsed.fatherName.trim(),
          mobile: parsed.mobile.trim(),
          email: parsed.email.trim().toLowerCase(),
          address: parsed.address.trim(),
          examTarget: parsed.examTarget || "UPSC Civil Services",
          photoUrl: defaultPhoto,
          idProofUrl:
            parsed.idProofUrl ||
            `VERIFIED-ID-${Date.now().toString().slice(-6)}`,
          idProofType: parsed.idProofType || "Aadhaar Card",
          shiftId: parsedShiftId,
          seatId: parsedSeatId,
          hostelRoomId: parsedHostelRoomId,
          hostelBedId: parsedHostelBedId,
          foodPlan: parsed.foodPlan || "None",
          securityDeposit: Number(parsed.securityDeposit || 0),
          joinDate,
          expiryDate,
          status: "Active",
        })
        .returning();

      if (parsedSeatId) {
        await tx
          .update(seats)
          .set({ status: "Occupied" })
          .where(eq(seats.id, parsedSeatId));
      }

      if (parsedHostelBedId) {
        await tx
          .update(hostelBeds)
          .set({ status: "Occupied", studentId: newStudent.id })
          .where(eq(hostelBeds.id, parsedHostelBedId));
      }

      let libraryFee = 1500;
      if (parsedShiftId) {
        const shiftRows = await tx
          .select()
          .from(shifts)
          .where(eq(shifts.id, parsedShiftId));
        if (shiftRows.length > 0) {
          libraryFee = shiftRows[0].price * monthsToAdd;
          if (monthsToAdd === 3) libraryFee = Math.round(libraryFee * 0.92);
          if (monthsToAdd === 6) libraryFee = Math.round(libraryFee * 0.86);
        }
      }

      let hostelFee = 0;
      if (parsedHostelRoomId) {
        const roomRows = await tx
          .select()
          .from(hostelRooms)
          .where(eq(hostelRooms.id, parsedHostelRoomId));
        if (roomRows.length > 0) {
          hostelFee = roomRows[0].rent * monthsToAdd;
        }
      }

      const totalAmount =
        libraryFee + hostelFee + Number(parsed.securityDeposit || 0);
      const isPaid = (parsed.paymentStatus || "Paid") === "Paid";
      const receiptNo = `${isPaid ? "RCP" : "INV"}-2025-${String(
        110 + nextNum
      ).padStart(4, "0")}`;
      const qrRef = `UPI-CRYSTAL-2025-${Math.floor(
        10000 + Math.random() * 90000
      )}`;

      const [createdPayment] = await tx
        .insert(payments)
        .values({
          studentId: newStudent.id,
          invoiceNo: receiptNo,
          amount: totalAmount,
          purpose: hostelFee > 0 ? "Admission + Hostel" : "Admission",
          period: parsed.billingDuration || "Monthly",
          libraryComponent: libraryFee,
          hostelComponent: hostelFee + Number(parsed.securityDeposit || 0),
          billingCycle:
            hostelFee > 0
              ? `${parsed.billingDuration || "Monthly"} Combined`
              : parsed.billingDuration || "Monthly",
          mode: parsed.paymentMode || "UPI QR",
          status: isPaid ? "Paid" : "Pending",
          qrRef,
          paidAt: isPaid ? joinDate : null,
          dueDate: joinDate,
          receiptNo,
        })
        .returning();

      await tx.insert(notifications).values({
        studentId: newStudent.id,
        title: `Admission Confirmed — ${regNo}`,
        message: `Welcome ${newStudent.name}! Your registration ${regNo} is active until ${expiryDate}. Amount ₹${totalAmount.toLocaleString(
          "en-IN"
        )} (${isPaid ? "Paid" : "Pending"}).`,
        type: "ADMISSION",
        read: false,
      });

      await tx.insert(auditLog).values({
        actorId: null,
        actorEmail: newStudent.email,
        actorRole: "PUBLIC_APPLICANT",
        action: "ADMISSION_CREATED",
        entityType: "students",
        entityId: String(newStudent.id),
        beforeState: null,
        afterState: JSON.stringify({
          regNo: newStudent.regNo,
          seatId: newStudent.seatId,
          amount: totalAmount,
        }),
        ip,
        userAgent,
      });

      return { student: newStudent, payment: createdPayment };
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error:
            error.issues[0]?.message ||
            "Please check all admission form fields.",
        },
        { status: 400 }
      );
    }
    logSafeError("POST /api/admissions", error, { ip });
    return NextResponse.json(
      { error: "Failed to submit admission form." },
      { status: 500 }
    );
  }
}
