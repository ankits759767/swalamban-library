import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { attendance, students, seats, notifications } from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { eq, and, isNull } from "drizzle-orm";
import { requireRole } from "@/lib/auth/rbac";
import { validateCsrfRequest } from "@/lib/auth/csrf";
import { logSafeError } from "@/lib/logger";

export async function POST(req: NextRequest) {
  try {
    const csrf = validateCsrfRequest(req);
    if (!csrf.valid && csrf.response) return csrf.response;

    await ensureDatabaseSeeded();
    const authResult = await requireRole(req, [
      "SUPER_ADMIN",
      "CO_ADMIN",
      "STUDENT",
    ]);
    if (!authResult.authorized) return authResult.response;

    const body = await req.json();
    const { studentId, regNo, method, actionType } = body;

    let studentRow = null;
    if (studentId) {
      const rows = await db
        .select()
        .from(students)
        .where(eq(students.id, Number(studentId)));
      studentRow = rows[0] || null;
    } else if (regNo) {
      const cleanReg = String(regNo).trim().toUpperCase();
      const rows = await db
        .select()
        .from(students)
        .where(eq(students.regNo, cleanReg));
      studentRow = rows[0] || null;
    }

    if (!studentRow) {
      return NextResponse.json(
        {
          error:
            "No student found with that Registration Number / QR Code. Try LIB2025-0001.",
        },
        { status: 404 }
      );
    }

    if (
      authResult.context.user.role === "STUDENT" &&
      studentRow.id !== authResult.context.user.studentId
    ) {
      return NextResponse.json({ error: "Not authorized for this student." }, { status: 403 });
    }

    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];
    const timeStr = now.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

    // Resolve seat number
    let seatNum = "Unassigned";
    if (studentRow.seatId) {
      const seatRows = await db
        .select()
        .from(seats)
        .where(eq(seats.id, studentRow.seatId));
      if (seatRows.length > 0) {
        seatNum = seatRows[0].seatNumber;
      }
    }

    // Check if student already has an open check-in today
    const openLogs = await db
      .select()
      .from(attendance)
      .where(
        and(
          eq(attendance.studentId, studentRow.id),
          eq(attendance.date, todayStr),
          isNull(attendance.checkOut)
        )
      );

    if (openLogs.length > 0 && actionType !== "force_checkin") {
      // Mark check-out
      const [updated] = await db
        .update(attendance)
        .set({ checkOut: timeStr })
        .where(eq(attendance.id, openLogs[0].id))
        .returning();

      await db.insert(notifications).values({
        studentId: studentRow.id,
        title: `Checked Out — ${studentRow.name}`,
        message: `${studentRow.name} (${studentRow.regNo}) checked out from Seat ${seatNum} at ${timeStr}.`,
        type: "ATTENDANCE",
        read: false,
      });

      return NextResponse.json({
        record: updated,
        student: studentRow,
        event: "CHECK_OUT",
        message: `Check-out recorded for ${studentRow.name} (${studentRow.regNo}) at ${timeStr}`,
      });
    }

    // Otherwise create new Check-In
    const [created] = await db
      .insert(attendance)
      .values({
        studentId: studentRow.id,
        checkIn: timeStr,
        checkOut: null,
        date: todayStr,
        method: method || "QR Scan",
        seatNumber: seatNum,
      })
      .returning();

    await db.insert(notifications).values({
      studentId: studentRow.id,
      title: `QR Check-In Verified — ${studentRow.name}`,
      message: `${studentRow.name} (${studentRow.regNo}) checked into Seat ${seatNum} at ${timeStr} via ${
        method || "QR Scan"
      }.`,
      type: "ATTENDANCE",
      read: false,
    });

    return NextResponse.json({
      record: created,
      student: studentRow,
      event: "CHECK_IN",
      message: `Check-in verified for ${studentRow.name} (${studentRow.regNo}) at Seat ${seatNum} • ${timeStr}`,
    });
  } catch (error) {
    logSafeError("POST /api/attendance", error);
    return NextResponse.json(
      { error: "Failed to record attendance" },
      { status: 500 }
    );
  }
}
