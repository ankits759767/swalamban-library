import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  halls,
  shifts,
  seats,
  students,
  feePlans,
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
    const { entity, action } = body;

    if (entity === "hall") {
      const { name, description, floor, hasAc, totalCapacity } = body;
      if (!name) {
        return NextResponse.json(
          { error: "Hall name is required" },
          { status: 400 }
        );
      }
      const [newHall] = await db
        .insert(halls)
        .values({
          name: name.trim(),
          description:
            description ||
            "Acoustic glass study hall with high-speed Wi-Fi and power sockets.",
          floor: floor || "1st Floor",
          hasAc: hasAc !== undefined ? Boolean(hasAc) : true,
          totalCapacity: Number(totalCapacity || 12),
        })
        .returning();

      // Auto-create 8 initial numbered seats for the new hall
      const prefix = name
        .trim()
        .replace(/[^A-Za-z]/g, "")
        .slice(0, 2)
        .toUpperCase() || "H";
      const countToCreate = Math.min(12, Math.max(4, Number(totalCapacity || 8)));
      const initialSeats = [];
      for (let i = 1; i <= countToCreate; i++) {
        initialSeats.push({
          hallId: newHall.id,
          seatNumber: `${prefix}${i}`,
          type: hasAc ? (i <= 4 ? "Cabin" : "AC") : "Window",
          status: "Available",
        });
      }
      await db.insert(seats).values(initialSeats);

      return NextResponse.json({ hall: newHall });
    }

    if (entity === "shift") {
      const { name, startTime, endTime, price, totalSeats } = body;
      if (!name || !startTime || !endTime || !price) {
        return NextResponse.json(
          { error: "Shift name, timing, and monthly price are required." },
          { status: 400 }
        );
      }
      const monthlyPrice = Number(price);
      const [newShift] = await db
        .insert(shifts)
        .values({
          name: name.trim(),
          startTime,
          endTime,
          price: monthlyPrice,
          totalSeats: Number(totalSeats || 30),
        })
        .returning();

      // Auto-create Monthly, Quarterly, Half-Yearly fee plans for this shift
      await db.insert(feePlans).values([
        {
          shiftId: newShift.id,
          duration: "Monthly",
          amount: monthlyPrice,
          discountLabel: "Standard Monthly",
        },
        {
          shiftId: newShift.id,
          duration: "Quarterly",
          amount: Math.round(monthlyPrice * 3 * 0.92),
          discountLabel: "Save 8% Quarterly",
        },
        {
          shiftId: newShift.id,
          duration: "Half-Yearly",
          amount: Math.round(monthlyPrice * 6 * 0.86),
          discountLabel: "Save 14% Half-Yearly",
        },
      ]);

      return NextResponse.json({ shift: newShift });
    }

    if (entity === "seat") {
      const { hallId, seatNumber, type, status } = body;
      if (!hallId || !seatNumber) {
        return NextResponse.json(
          { error: "Hall and seat number are required." },
          { status: 400 }
        );
      }
      const [newSeat] = await db
        .insert(seats)
        .values({
          hallId: Number(hallId),
          seatNumber: seatNumber.trim().toUpperCase(),
          type: type || "AC",
          status: status || "Available",
        })
        .returning();
      return NextResponse.json({ seat: newSeat });
    }

    if (action === "allot_seat") {
      const { seatId, status, studentId, shiftId, type } = body;
      if (!seatId) {
        return NextResponse.json(
          { error: "Seat ID is required." },
          { status: 400 }
        );
      }

      const parsedSeatId = Number(seatId);

      // Free any existing student who had this seat if status != Occupied or different student
      const currentOccupants = await db
        .select()
        .from(students)
        .where(eq(students.seatId, parsedSeatId));

      for (const occ of currentOccupants) {
        if (!studentId || occ.id !== Number(studentId) || status !== "Occupied") {
          await db
            .update(students)
            .set({ seatId: null })
            .where(eq(students.id, occ.id));
        }
      }

      // Update seat status & type
      const updatePayload: { status: string; type?: string } = {
        status: status || "Available",
      };
      if (type) updatePayload.type = type;

      const [updatedSeat] = await db
        .update(seats)
        .set(updatePayload)
        .where(eq(seats.id, parsedSeatId))
        .returning();

      // If assigning to a student
      if (studentId && status === "Occupied") {
        const parsedStudentId = Number(studentId);
        const targetStudentRows = await db
          .select()
          .from(students)
          .where(eq(students.id, parsedStudentId));

        if (targetStudentRows.length > 0) {
          const prevSeatId = targetStudentRows[0].seatId;
          if (prevSeatId && prevSeatId !== parsedSeatId) {
            await db
              .update(seats)
              .set({ status: "Available" })
              .where(eq(seats.id, prevSeatId));
          }

          await db
            .update(students)
            .set({
              seatId: parsedSeatId,
              ...(shiftId ? { shiftId: Number(shiftId) } : {}),
            })
            .where(eq(students.id, parsedStudentId));

          await db.insert(notifications).values({
            studentId: parsedStudentId,
            title: `Seat ${updatedSeat.seatNumber} Allotted`,
            message: `${targetStudentRows[0].name} (${targetStudentRows[0].regNo}) has been assigned Seat ${updatedSeat.seatNumber} (${updatedSeat.type}).`,
            type: "ADMISSION",
            read: false,
          });
        }
      }

      return NextResponse.json({ seat: updatedSeat });
    }

    return NextResponse.json({ error: "Invalid seat action" }, { status: 400 });
  } catch (error) {
    logSafeError("POST /api/seats", error);
    return NextResponse.json(
      { error: "Failed to process seat/hall/shift operation" },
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
    const entity = searchParams.get("entity");
    const id = Number(searchParams.get("id"));

    if (!entity || !id) {
      return NextResponse.json(
        { error: "Entity and ID required" },
        { status: 400 }
      );
    }

    if (entity === "seat") {
      await db
        .update(students)
        .set({ seatId: null })
        .where(eq(students.seatId, id));
      await db.delete(seats).where(eq(seats.id, id));
      return NextResponse.json({ ok: true });
    }

    if (entity === "shift") {
      await db.delete(feePlans).where(eq(feePlans.shiftId, id));
      await db.delete(shifts).where(eq(shifts.id, id));
      return NextResponse.json({ ok: true });
    }

    if (entity === "hall") {
      await db.delete(seats).where(eq(seats.hallId, id));
      await db.delete(halls).where(eq(halls.id, id));
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown entity" }, { status: 400 });
  } catch (error) {
    logSafeError("DELETE /api/seats", error);
    return NextResponse.json(
      { error: "Failed to delete item" },
      { status: 500 }
    );
  }
}
