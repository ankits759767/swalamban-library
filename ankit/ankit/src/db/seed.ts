import { AUTH_DDL } from "@/db/auth-ddl";
import { bootstrapAccounts } from "@/db/bootstrap";
import { db, pool } from "@/db";
import {
  halls,
  shifts,
  seats,
  students,
  feePlans,
  payments,
  attendance,
  hostelRooms,
  hostelBeds,
  notifications,
} from "@/db/schema";
import { count } from "drizzle-orm";

let isInitialized = false;
let initPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded() {
  if (isInitialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      // Ensure all tables exist via DDL so cold starts never fail.
      // A least-privilege DB user cannot run DDL; that is fine if the schema already exists.
      try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'VIEWER',
          student_id INTEGER,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS halls (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL,
          floor TEXT NOT NULL DEFAULT 'Ground Floor',
          has_ac BOOLEAN NOT NULL DEFAULT TRUE,
          total_capacity INTEGER NOT NULL DEFAULT 20
        );
        CREATE TABLE IF NOT EXISTS shifts (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          start_time TEXT NOT NULL,
          end_time TEXT NOT NULL,
          price INTEGER NOT NULL,
          total_seats INTEGER NOT NULL DEFAULT 40
        );
        CREATE TABLE IF NOT EXISTS seats (
          id SERIAL PRIMARY KEY,
          hall_id INTEGER NOT NULL,
          seat_number TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'AC',
          status TEXT NOT NULL DEFAULT 'Available'
        );
        CREATE TABLE IF NOT EXISTS students (
          id SERIAL PRIMARY KEY,
          reg_no TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          father_name TEXT NOT NULL,
          mobile TEXT NOT NULL,
          email TEXT NOT NULL,
          address TEXT NOT NULL,
          exam_target TEXT DEFAULT 'UPSC CSE',
          photo_url TEXT NOT NULL,
          id_proof_url TEXT NOT NULL,
          id_proof_type TEXT NOT NULL DEFAULT 'Aadhaar Card',
          shift_id INTEGER,
          seat_id INTEGER,
          hostel_room_id INTEGER,
          hostel_bed_id INTEGER,
          food_plan TEXT DEFAULT 'None',
          security_deposit INTEGER DEFAULT 0,
          join_date TEXT NOT NULL,
          expiry_date TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'Active',
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS fee_plans (
          id SERIAL PRIMARY KEY,
          shift_id INTEGER NOT NULL,
          duration TEXT NOT NULL,
          amount INTEGER NOT NULL,
          discount_label TEXT DEFAULT 'Standard Rate'
        );
        CREATE TABLE IF NOT EXISTS payments (
          id SERIAL PRIMARY KEY,
          student_id INTEGER NOT NULL,
          amount INTEGER NOT NULL,
          library_component INTEGER NOT NULL DEFAULT 0,
          hostel_component INTEGER NOT NULL DEFAULT 0,
          billing_cycle TEXT NOT NULL DEFAULT 'Monthly',
          mode TEXT NOT NULL DEFAULT 'UPI QR',
          status TEXT NOT NULL DEFAULT 'Paid',
          qr_ref TEXT NOT NULL,
          paid_at TEXT,
          due_date TEXT NOT NULL,
          receipt_no TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS attendance (
          id SERIAL PRIMARY KEY,
          student_id INTEGER NOT NULL,
          check_in TEXT NOT NULL,
          check_out TEXT,
          date TEXT NOT NULL,
          method TEXT NOT NULL DEFAULT 'QR Scan',
          seat_number TEXT DEFAULT '-'
        );
        CREATE TABLE IF NOT EXISTS hostel_rooms (
          id SERIAL PRIMARY KEY,
          room_no TEXT NOT NULL UNIQUE,
          floor TEXT NOT NULL,
          capacity INTEGER NOT NULL,
          rent INTEGER NOT NULL,
          type TEXT NOT NULL,
          amenities TEXT NOT NULL DEFAULT 'Wi-Fi, Study Table, Attached Bath'
        );
        CREATE TABLE IF NOT EXISTS hostel_beds (
          id SERIAL PRIMARY KEY,
          room_id INTEGER NOT NULL,
          bed_no TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'Available',
          student_id INTEGER
        );
        CREATE TABLE IF NOT EXISTS notifications (
          id SERIAL PRIMARY KEY,
          student_id INTEGER,
          title TEXT NOT NULL,
          message TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'FEE_DUE',
          read BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS invoice_no TEXT NOT NULL DEFAULT 'INV-2025-0001';
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'Library Fee';
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS period TEXT NOT NULL DEFAULT 'Mar 2025';
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS utr TEXT;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS qr_payload TEXT;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS marked_by TEXT DEFAULT 'System Admin';
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS notes TEXT;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW();

        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS payment_logs (
          id SERIAL PRIMARY KEY,
          payment_id INTEGER,
          action TEXT NOT NULL,
          by_user TEXT NOT NULL,
          ip TEXT NOT NULL DEFAULT '127.0.0.1',
          details TEXT,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_login_count INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMP;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_ip TEXT;

        CREATE TABLE IF NOT EXISTS audit_log (
          id SERIAL PRIMARY KEY,
          actor_id INTEGER,
          actor_email TEXT NOT NULL,
          actor_role TEXT NOT NULL,
          action TEXT NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          before_state TEXT,
          after_state TEXT,
          ip TEXT NOT NULL DEFAULT '127.0.0.1',
          user_agent TEXT DEFAULT 'unknown',
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
      `);

      await pool.query(AUTH_DDL);
      } catch (ddlErr) {
        if ((ddlErr as { code?: string }).code !== "42501") throw ddlErr; // insufficient_privilege
        const found = await pool.query(
          `SELECT to_regclass('public.users') IS NOT NULL AND to_regclass('public.sessions') IS NOT NULL
             AND to_regclass('public.accounts') IS NOT NULL AND to_regclass('public.audit_log') IS NOT NULL
             AND to_regclass('public.payment_settings') IS NOT NULL AS ready`
        );
        if (!found.rows[0]?.ready) {
          throw new Error(
            "DB user cannot create tables and the schema is incomplete. Run once with the owner DATABASE_URL, or apply src/db/migrations as admin."
          );
        }
        console.warn("[seed] DDL skipped (limited DB user); tables already exist.");
      }
      await bootstrapAccounts();

      // Payment / library settings start EMPTY. Fill them in the app (Payment QR Codes tab).
      const settingsCheck = await pool.query(`SELECT COUNT(*)::int AS cnt FROM settings`);
      if ((settingsCheck.rows[0]?.cnt ?? 0) === 0) {
        await pool.query(`
          INSERT INTO settings (key, value) VALUES
            ('upi_id', ''),
            ('display_name', ''),
            ('bank_account_name', ''),
            ('bank_ifsc', ''),
            ('qr_color', '#00838F'),
            ('qr_logo_url', ''),
            ('razorpay_key_id', ''),
            ('razorpay_key_secret', ''),
            ('library_address', ''),
            ('library_phone', '')
          ON CONFLICT (key) DO NOTHING;
        `);
      }

      const existingHalls = await db.select({ value: count() }).from(halls);
      if (existingHalls[0].value > 0) {
        isInitialized = true;
        return;
      }

      // 1. Seed Halls
      const insertedHalls = await db
        .insert(halls)
        .values([
          {
            name: "Hall A — Crystal AC Sanctuary",
            description:
              "Soundproof glass cubicles, dual power sockets, ergonomic mesh seating & 300 Mbps dual-band fiber.",
            floor: "1st Floor",
            hasAc: true,
            totalCapacity: 16,
          },
          {
            name: "Hall B — Deep Focus Silent Zone",
            description:
              "Zero-whisper acoustic cabin zone with warm LED desk task lamps and individual locker drawers.",
            floor: "2nd Floor",
            hasAc: true,
            totalCapacity: 12,
          },
          {
            name: "Hall C — Natural Breeze Terrace Wing",
            description:
              "Sunlit panoramic window study bays with cross-ventilation, indoor bamboo palms & wide desks.",
            floor: "3rd Floor",
            hasAc: false,
            totalCapacity: 8,
          },
        ])
        .returning();

      const hallAId = insertedHalls[0].id;
      const hallBId = insertedHalls[1].id;
      const hallCId = insertedHalls[2].id;

      // 2. Seed Shifts
      const insertedShifts = await db
        .insert(shifts)
        .values([
          {
            name: "Morning Crest Shift",
            startTime: "06:00 AM",
            endTime: "02:00 PM",
            price: 1200,
            totalSeats: 36,
          },
          {
            name: "Evening Scholar Shift",
            startTime: "02:00 PM",
            endTime: "10:00 PM",
            price: 1200,
            totalSeats: 36,
          },
          {
            name: "Full Day Executive (16 Hrs)",
            startTime: "06:00 AM",
            endTime: "10:00 PM",
            price: 1950,
            totalSeats: 24,
          },
          {
            name: "Night Owl Marathon",
            startTime: "10:00 PM",
            endTime: "06:00 AM",
            price: 1100,
            totalSeats: 20,
          },
          {
            name: "24x7 Reserved Cabin Pass",
            startTime: "12:00 AM",
            endTime: "11:59 PM",
            price: 2600,
            totalSeats: 16,
          },
        ])
        .returning();

      const morningShift = insertedShifts[0];
      const eveningShift = insertedShifts[1];
      const fullDayShift = insertedShifts[2];
      const nightShift = insertedShifts[3];
      const pass24x7Shift = insertedShifts[4];

      // 3. Seed Fee Plans per shift
      await db.insert(feePlans).values([
        {
          shiftId: morningShift.id,
          duration: "Monthly",
          amount: 1200,
          discountLabel: "Standard Monthly",
        },
        {
          shiftId: morningShift.id,
          duration: "Quarterly",
          amount: 3300,
          discountLabel: "Save ₹300 (8% Off)",
        },
        {
          shiftId: morningShift.id,
          duration: "Half-Yearly",
          amount: 6200,
          discountLabel: "Save ₹1,000 (14% Off)",
        },
        {
          shiftId: eveningShift.id,
          duration: "Monthly",
          amount: 1200,
          discountLabel: "Standard Monthly",
        },
        {
          shiftId: eveningShift.id,
          duration: "Quarterly",
          amount: 3300,
          discountLabel: "Save ₹300 (8% Off)",
        },
        {
          shiftId: fullDayShift.id,
          duration: "Monthly",
          amount: 1950,
          discountLabel: "Most Popular Plan",
        },
        {
          shiftId: fullDayShift.id,
          duration: "Quarterly",
          amount: 5400,
          discountLabel: "Save ₹450 + Free Locker",
        },
        {
          shiftId: fullDayShift.id,
          duration: "Half-Yearly",
          amount: 10200,
          discountLabel: "Save ₹1,500 + Priority Cabin",
        },
        {
          shiftId: nightShift.id,
          duration: "Monthly",
          amount: 1100,
          discountLabel: "Includes Night Coffee Access",
        },
        {
          shiftId: pass24x7Shift.id,
          duration: "Monthly",
          amount: 2600,
          discountLabel: "Dedicated Personal Cabin 24x7",
        },
        {
          shiftId: pass24x7Shift.id,
          duration: "Quarterly",
          amount: 7200,
          discountLabel: "Save ₹600 + Private Locker",
        },
      ]);

      // 4. Seed 36 Seats across Halls A, B, C
      const seatValues: Array<{
        hallId: number;
        seatNumber: string;
        type: string;
        status: string;
      }> = [];

      // Hall A: A1 to A16
      const hallAStatuses = [
        "Occupied",
        "Occupied",
        "Available",
        "Occupied",
        "Reserved",
        "Available",
        "Occupied",
        "Available",
        "Occupied",
        "Available",
        "Maintenance",
        "Available",
        "Occupied",
        "Available",
        "Reserved",
        "Available",
      ];
      const hallATypes = [
        "Cabin",
        "Cabin",
        "Cabin",
        "Cabin",
        "Window",
        "Window",
        "Window",
        "Window",
        "AC",
        "AC",
        "AC",
        "AC",
        "AC",
        "AC",
        "Window",
        "Cabin",
      ];
      for (let i = 0; i < 16; i++) {
        seatValues.push({
          hallId: hallAId,
          seatNumber: `A${i + 1}`,
          type: hallATypes[i],
          status: hallAStatuses[i],
        });
      }

      // Hall B: B1 to B12
      const hallBStatuses = [
        "Occupied",
        "Available",
        "Occupied",
        "Available",
        "Reserved",
        "Available",
        "Occupied",
        "Available",
        "Available",
        "Maintenance",
        "Available",
        "Available",
      ];
      for (let i = 0; i < 12; i++) {
        seatValues.push({
          hallId: hallBId,
          seatNumber: `B${i + 1}`,
          type: i < 6 ? "Cabin" : "Window",
          status: hallBStatuses[i],
        });
      }

      // Hall C: C1 to C8
      const hallCStatuses = [
        "Occupied",
        "Available",
        "Available",
        "Reserved",
        "Available",
        "Available",
        "Available",
        "Available",
      ];
      for (let i = 0; i < 8; i++) {
        seatValues.push({
          hallId: hallCId,
          seatNumber: `C${i + 1}`,
          type: i < 4 ? "Window" : "Non-AC",
          status: hallCStatuses[i],
        });
      }

      seatValues.forEach((sv) => { sv.status = "Available"; });
      const insertedSeats = await db.insert(seats).values(seatValues).returning();

      // 5. Seed Hostel Rooms & Beds
      const insertedRooms = await db
        .insert(hostelRooms)
        .values([
          {
            roomNo: "CR-101",
            floor: "1st Floor Residency",
            capacity: 1,
            rent: 8500,
            type: "Single Executive AC",
            amenities:
              "Private Balcony, Daikin Inverter AC, Orthopedic Mattress, Personal Bookshelf, High-Speed LAN",
          },
          {
            roomNo: "CR-102",
            floor: "1st Floor Residency",
            capacity: 2,
            rent: 6200,
            type: "Double Crystal AC",
            amenities:
              "Twin Study Desks, Split AC, En-suite Geyser Bath, Individual Steel Wardrobes, RO Water",
          },
          {
            roomNo: "CR-201",
            floor: "2nd Floor Residency",
            capacity: 2,
            rent: 6200,
            type: "Double Crystal AC",
            amenities:
              "Twin Study Desks, Split AC, En-suite Geyser Bath, Individual Steel Wardrobes, RO Water",
          },
          {
            roomNo: "CR-202",
            floor: "2nd Floor Residency",
            capacity: 3,
            rent: 4800,
            type: "Triple Scholar Suite",
            amenities:
              "Cross-Ventilated Large Suite, 3 Ergonomic Study Stations, Biometric Lock, Laundry Included",
          },
          {
            roomNo: "CR-301",
            floor: "3rd Floor Residency",
            capacity: 2,
            rent: 6500,
            type: "Double Terrace AC",
            amenities:
              "Terrace Garden Access, Split AC, Soundproof Windows, Mini Refrigerator, Housekeeping",
          },
        ])
        .returning();

      const bedValues: Array<{
        roomId: number;
        bedNo: string;
        status: string;
        studentId: number | null;
      }> = [
        {
          roomId: insertedRooms[0].id,
          bedNo: "CR-101-A",
          status: "Occupied",
          studentId: 1,
        },
        {
          roomId: insertedRooms[1].id,
          bedNo: "CR-102-A",
          status: "Occupied",
          studentId: 2,
        },
        {
          roomId: insertedRooms[1].id,
          bedNo: "CR-102-B",
          status: "Occupied",
          studentId: 4,
        },
        {
          roomId: insertedRooms[2].id,
          bedNo: "CR-201-A",
          status: "Occupied",
          studentId: 6,
        },
        {
          roomId: insertedRooms[2].id,
          bedNo: "CR-201-B",
          status: "Available",
          studentId: null,
        },
        {
          roomId: insertedRooms[3].id,
          bedNo: "CR-202-A",
          status: "Occupied",
          studentId: 8,
        },
        {
          roomId: insertedRooms[3].id,
          bedNo: "CR-202-B",
          status: "Reserved",
          studentId: null,
        },
        {
          roomId: insertedRooms[3].id,
          bedNo: "CR-202-C",
          status: "Available",
          studentId: null,
        },
        {
          roomId: insertedRooms[4].id,
          bedNo: "CR-301-A",
          status: "Available",
          studentId: null,
        },
        {
          roomId: insertedRooms[4].id,
          bedNo: "CR-301-B",
          status: "Maintenance",
          studentId: null,
        },
      ];

      bedValues.forEach((bv) => { bv.status = "Available"; bv.studentId = null; });
      const insertedBeds = await db
        .insert(hostelBeds)
        .values(bedValues)
        .returning();

      // No demo students, payments, attendance or notifications are created.
      // Real records come from the admission form and the admin screens.

      isInitialized = true;
    } catch (err) {
      console.error("Database seed error:", err);
      initPromise = null;
      throw err;
    }
  })();

  return initPromise;
}