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
  settings,
} from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { asc, eq, sql } from "drizzle-orm";
import { ZodError } from "zod";
import { AdmissionSchema } from "@/lib/validation/schemas";
import { validateCsrfRequest } from "@/lib/auth/csrf";
import { extractRequestMeta } from "@/lib/auth/rbac";
import { logSafeError } from "@/lib/logger";
import { cleanPhoto } from "@/lib/safe-data";
import { expireReservations, HOLD_MINUTES } from "@/lib/reservations";
import { toPublicPaymentSettings } from "@/lib/paymentSettings";

export const dynamic = "force-dynamic";

/** A problem the applicant can fix (seat taken, unknown shift…). */
class AdmissionConflictError extends Error {}

export async function GET() {
  try {
    await ensureDatabaseSeeded();
    await expireReservations();
    const [allHalls, allShifts, allSeats, allFeePlans, allRooms, allBeds, allSettings] =
      await Promise.all([
        db.select().from(halls).orderBy(asc(halls.id)),
        db.select().from(shifts).orderBy(asc(shifts.id)),
        db.select().from(seats).orderBy(asc(seats.id)),
        db.select().from(feePlans).orderBy(asc(feePlans.id)),
        db.select().from(hostelRooms).orderBy(asc(hostelRooms.id)),
        db.select().from(hostelBeds).orderBy(asc(hostelBeds.id)),
        db.select().from(settings),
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
      paymentSettings: toPublicPaymentSettings(allSettings),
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
    await expireReservations();
    const rawBody: unknown = await req.json();
    const parsed = AdmissionSchema.parse(rawBody);

    const result = await db.transaction(async (tx) => {
      // One admission at a time: keeps registration numbers unique and
      // stops two applicants from taking the same seat or bed.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(7001)`);

      if (parsed.utr) { const [used] = await tx.select({ id: payments.id }).from(payments).where(eq(payments.utr, parsed.utr)); if (used) throw new AdmissionConflictError("This UPI reference is already recorded. Contact reception."); }
      const duplicates = await tx.select({ id: students.id }).from(students).where(sql`lower(${students.email}) = ${parsed.email.trim().toLowerCase()} OR ${students.mobile} = ${parsed.mobile.trim()}`);
      if (duplicates.length) throw new AdmissionConflictError("An admission already exists for this email or mobile. Please contact reception.");
      const existing = await tx.select({ regNo: students.regNo }).from(students);
      const lastSerial = existing.reduce((max, row) => {
        const serial = Number(row.regNo.split("-").pop());
        return Number.isFinite(serial) && serial > max ? serial : max;
      }, 0);
      const nextNum = lastSerial + 1;

      const today = new Date();
      const year = today.getFullYear();
      const regNo = `SPA${year}-${String(nextNum).padStart(4, "0")}`;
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

      // Prices always come from the database, never from the browser.
      if (!parsedShiftId) {
        throw new AdmissionConflictError("Please select a shift.");
      }
      const [shift] = await tx.select().from(shifts).where(eq(shifts.id, parsedShiftId));
      if (!shift) throw new AdmissionConflictError("The selected shift was not found.");

      if (parsedSeatId) {
        const [seat] = await tx.select().from(seats).where(eq(seats.id, parsedSeatId));
        if (!seat) throw new AdmissionConflictError("The selected seat was not found.");
        if (seat.status !== "Available") {
          throw new AdmissionConflictError(
            "This seat has just been taken. Please choose another seat."
          );
        }
      }

      let hostelFee = 0;
      if (parsedHostelRoomId) {
        const [room] = await tx
          .select()
          .from(hostelRooms)
          .where(eq(hostelRooms.id, parsedHostelRoomId));
        if (!room) throw new AdmissionConflictError("The selected hostel room was not found.");
        hostelFee = room.rent * monthsToAdd;
      }
      if (parsedHostelBedId) {
        const [bed] = await tx
          .select()
          .from(hostelBeds)
          .where(eq(hostelBeds.id, parsedHostelBedId));
        if (!bed || (parsedHostelRoomId && bed.roomId !== parsedHostelRoomId)) {
          throw new AdmissionConflictError("The selected hostel bed was not found.");
        }
        if (bed.status !== "Available") {
          throw new AdmissionConflictError(
            "This hostel bed has just been taken. Please choose another bed."
          );
        }
      }

      const defaultPhoto = cleanPhoto(parsed.photoUrl);

      const [newStudent] = await tx
        .insert(students)
        .values({
          regNo,
          name: parsed.name.trim(),
          fatherName: parsed.fatherName.trim(),
          mobile: parsed.mobile.trim(),
          email: parsed.email.trim().toLowerCase(),
          address: parsed.address.trim(),
          examTarget: parsed.examTarget || "General",
          photoUrl: defaultPhoto,
          idProofUrl: parsed.idProofUrl || "Not provided",
          idProofType: parsed.idProofType || "Aadhaar Card",
          shiftId: parsedShiftId,
          seatId: parsedSeatId,
          hostelRoomId: parsedHostelRoomId,
          hostelBedId: parsedHostelBedId,
          foodPlan: parsed.foodPlan || "None",
          securityDeposit: parsed.hostelRoomId ? 3000 : 0,
          joinDate,
          expiryDate,
          status: "Pending",
        })
        .returning();

      if (parsedSeatId) {
        await tx
          .update(seats)
          .set({ status: "Reserved" })
          .where(eq(seats.id, parsedSeatId));
      }

      if (parsedHostelBedId) {
        await tx
          .update(hostelBeds)
          .set({ status: "Reserved", studentId: newStudent.id })
          .where(eq(hostelBeds.id, parsedHostelBedId));
      }

      let libraryFee = shift.price * monthsToAdd;
      if (monthsToAdd === 3) libraryFee = Math.round(libraryFee * 0.92);
      if (monthsToAdd === 6) libraryFee = Math.round(libraryFee * 0.86);

      const totalAmount = libraryFee + hostelFee + (parsedHostelRoomId ? 3000 : 0);
      const qrRef = `UPI-SWL-${year}-${Math.floor(10000 + Math.random() * 90000)}`;

      // A visitor can never mark their own fee as paid. Every public admission
      // starts as "Pending"; staff confirm it after checking the UPI transaction.
      const [createdPayment] = await tx
        .insert(payments)
        .values({
          studentId: newStudent.id,
          invoiceNo: `INV-${year}-NEW-${crypto.randomUUID()}`,
          amount: totalAmount,
          purpose: hostelFee > 0 ? "Admission + Hostel" : "Admission",
          period: parsed.billingDuration || "Monthly",
          libraryComponent: libraryFee,
          hostelComponent: hostelFee + (parsedHostelRoomId ? 3000 : 0),
          billingCycle:
            hostelFee > 0
              ? `${parsed.billingDuration || "Monthly"} Combined`
              : parsed.billingDuration || "Monthly",
          mode: parsed.paymentMode || "UPI QR",
          status: "Pending",
          qrRef,
          utr: parsed.utr ? parsed.utr : null,
          paidAt: null,
          dueDate: joinDate,
          receiptNo: `INV-${year}-NEW-${crypto.randomUUID()}`,
        })
        .returning();

      const documentNo = `INV-${year}-${String(createdPayment.id).padStart(4, "0")}`;
      const [numberedPayment] = await tx
        .update(payments)
        .set({ invoiceNo: documentNo, receiptNo: documentNo })
        .where(eq(payments.id, createdPayment.id))
        .returning();

      await tx.insert(notifications).values({
        studentId: newStudent.id,
        title: `Admission Received — ${regNo}`,
        message: `Welcome ${newStudent.name}! Your registration ${regNo} is saved. Fee ₹${totalAmount.toLocaleString(
          "en-IN"
        )} is pending; it is confirmed once the academy verifies your payment.`,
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
          paymentStatus: "Pending",
        }),
        ip,
        userAgent,
      });

      return { student: newStudent, payment: numberedPayment, holdMinutes: HOLD_MINUTES };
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
    if (error && typeof error === "object" && "cause" in error && (error.cause as { code?: string })?.code === "23505") return NextResponse.json({ error: "Duplicate application or transaction reference." }, { status: 409 });
    if (error instanceof AdmissionConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof Error && error.message.includes("Photo must")) return NextResponse.json({ error: error.message }, { status: 400 });
    logSafeError("POST /api/admissions", error, { ip });
    return NextResponse.json(
      { error: "Failed to submit admission form." },
      { status: 500 }
    );
  }
}
