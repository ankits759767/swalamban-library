import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { hostelBeds, seats, students } from "@/db/schema";

export const HOLD_MINUTES = 30;

export async function expireReservations(): Promise<number> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(7002)`);
    const expired = await tx.select().from(students).where(and(eq(students.status, "Pending"), lt(students.createdAt, new Date(Date.now() - HOLD_MINUTES * 60_000)))).for("update");
    for (const student of expired) {
      if (student.seatId) await tx.update(seats).set({ status: "Available" }).where(and(eq(seats.id, student.seatId), eq(seats.status, "Reserved")));
      if (student.hostelBedId) await tx.update(hostelBeds).set({ status: "Available", studentId: null }).where(and(eq(hostelBeds.id, student.hostelBedId), eq(hostelBeds.studentId, student.id), eq(hostelBeds.status, "Reserved")));
      await tx.update(students).set({ status: "Expired", seatId: null, hostelBedId: null, hostelRoomId: null }).where(eq(students.id, student.id));
    }
    return expired.length;
  });
}

