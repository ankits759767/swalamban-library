import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  hostelRooms,
  hostelBeds,
  students,
  notifications,
} from "@/db/schema";
import { ensureDatabaseSeeded } from "@/db/seed";
import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth/rbac";
import { validateCsrfRequest } from "@/lib/auth/csrf";
import { logSafeError } from "@/lib/logger";

export async function POST(req: NextRequest) {
  try {
    const csrf = validateCsrfRequest(req);
    if (!csrf.valid && csrf.response) return csrf.response;

    await ensureDatabaseSeeded();
    const authResult = await requireRole(req, ["SUPER_ADMIN", "CO_ADMIN"]);
    if (!authResult.authorized) return authResult.response;

    const body = await req.json();
    const { action } = body;

    if (action === "create_room") {
      const { roomNo, floor, capacity, rent, type, amenities } = body;
      if (!roomNo || !rent) {
        return NextResponse.json(
          { error: "Room number and monthly rent are required." },
          { status: 400 }
        );
      }

      const cap = Math.min(6, Math.max(1, Number(capacity || 2)));
      const [newRoom] = await db
        .insert(hostelRooms)
        .values({
          roomNo: roomNo.trim().toUpperCase(),
          floor: floor || "2nd Floor Residency",
          capacity: cap,
          rent: Number(rent),
          type: type || "Double Crystal AC",
          amenities:
            amenities ||
            "Split AC, Study Desk, Attached Geyser Bath, High-Speed Wi-Fi",
        })
        .returning();

      const bedLabels = ["A", "B", "C", "D", "E", "F"];
      const bedsToInsert = [];
      for (let i = 0; i < cap; i++) {
        bedsToInsert.push({
          roomId: newRoom.id,
          bedNo: `${newRoom.roomNo}-${bedLabels[i]}`,
          status: "Available",
          studentId: null,
        });
      }
      await db.insert(hostelBeds).values(bedsToInsert);

      return NextResponse.json({ room: newRoom });
    }

    if (action === "allot_bed") {
      const { bedId, status, studentId, foodPlan, securityDeposit } = body;
      if (!bedId) {
        return NextResponse.json(
          { error: "Bed ID is required" },
          { status: 400 }
        );
      }

      const parsedBedId = Number(bedId);
      const bedRows = await db
        .select()
        .from(hostelBeds)
        .where(eq(hostelBeds.id, parsedBedId));

      if (bedRows.length === 0) {
        return NextResponse.json({ error: "Bed not found" }, { status: 404 });
      }
      const targetBed = bedRows[0];

      // Clear previous student on this bed if unallotting or changing student
      if (
        targetBed.studentId &&
        (status !== "Occupied" || Number(studentId) !== targetBed.studentId)
      ) {
        await db
          .update(students)
          .set({ hostelRoomId: null, hostelBedId: null })
          .where(eq(students.id, targetBed.studentId));
      }

      const newStudentId =
        status === "Occupied" && studentId ? Number(studentId) : null;

      // If assigning to a student, free any old bed they had
      if (newStudentId) {
        const stuRows = await db
          .select()
          .from(students)
          .where(eq(students.id, newStudentId));
        if (stuRows.length > 0 && stuRows[0].hostelBedId) {
          const oldBedId = stuRows[0].hostelBedId;
          if (oldBedId !== parsedBedId) {
            await db
              .update(hostelBeds)
              .set({ status: "Available", studentId: null })
              .where(eq(hostelBeds.id, oldBedId));
          }
        }

        await db
          .update(students)
          .set({
            hostelRoomId: targetBed.roomId,
            hostelBedId: parsedBedId,
            ...(foodPlan ? { foodPlan } : {}),
            ...(securityDeposit !== undefined
              ? { securityDeposit: Number(securityDeposit) }
              : {}),
          })
          .where(eq(students.id, newStudentId));

        if (stuRows.length > 0) {
          await db.insert(notifications).values({
            studentId: newStudentId,
            title: `Hostel Bed ${targetBed.bedNo} Allotted`,
            message: `${stuRows[0].name} has been allotted Bed ${
              targetBed.bedNo
            } with ${foodPlan || stuRows[0].foodPlan || "Standard"} plan.`,
            type: "ADMISSION",
            read: false,
          });
        }
      }

      const [updatedBed] = await db
        .update(hostelBeds)
        .set({
          status: status || "Available",
          studentId: newStudentId,
        })
        .where(eq(hostelBeds.id, parsedBedId))
        .returning();

      return NextResponse.json({ bed: updatedBed });
    }

    return NextResponse.json({ error: "Invalid hostel action" }, { status: 400 });
  } catch (error) {
    logSafeError("POST /api/hostel", error);
    return NextResponse.json(
      { error: "Failed to process hostel operation" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const csrf = validateCsrfRequest(req);
    if (!csrf.valid && csrf.response) return csrf.response;

    await ensureDatabaseSeeded();
    const authResult = await requireRole(req, ["SUPER_ADMIN"]);
    if (!authResult.authorized) return authResult.response;

    const { searchParams } = new URL(req.url);
    const roomId = Number(searchParams.get("roomId"));
    if (!roomId) {
      return NextResponse.json(
        { error: "Room ID required" },
        { status: 400 }
      );
    }

    await db
      .update(students)
      .set({ hostelRoomId: null, hostelBedId: null })
      .where(eq(students.hostelRoomId, roomId));
    await db.delete(hostelBeds).where(eq(hostelBeds.roomId, roomId));
    await db.delete(hostelRooms).where(eq(hostelRooms.id, roomId));

    return NextResponse.json({ ok: true });
  } catch (error) {
    logSafeError("DELETE /api/hostel", error);
    return NextResponse.json(
      { error: "Failed to delete hostel room" },
      { status: 500 }
    );
  }
}
