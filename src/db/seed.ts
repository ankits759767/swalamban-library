import { AUTH_DDL } from "@/db/auth-ddl";
import { bootstrapAccounts } from "@/db/bootstrap";
import { rebrandLegacyData } from "@/db/rebrand";
import { db } from "@/db";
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
import { count, sql } from "drizzle-orm";

/** Sample students, payments and attendance are created only when SEED_DEMO_DATA=true. */
const SEED_DEMO_DATA = process.env.SEED_DEMO_DATA === "true";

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
      await db.execute(sql.raw(`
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
      `));

      await db.execute(sql.raw(AUTH_DDL));
      await db.execute(sql.raw(`CREATE UNIQUE INDEX IF NOT EXISTS payments_utr_unique ON payments(utr) WHERE utr IS NOT NULL AND utr <> ''`));
      await db.execute(sql.raw(`INSERT INTO payment_settings (id, upi_id) VALUES (1, 'set-your-upi@bank') ON CONFLICT (id) DO NOTHING`));
      } catch (ddlErr) {
        if ((ddlErr as { code?: string }).code !== "42501") throw ddlErr; // insufficient_privilege
        const found = await db.execute(sql.raw(
          `SELECT to_regclass('public.users') IS NOT NULL AND to_regclass('public.sessions') IS NOT NULL
             AND to_regclass('public.accounts') IS NOT NULL AND to_regclass('public.audit_log') IS NOT NULL
             AND to_regclass('public.payment_settings') IS NOT NULL AS ready`
        ));
        if (!found.rows[0]?.ready) {
          throw new Error(
            "DB user cannot create tables and the schema is incomplete. Run once with the owner DATABASE_URL, or apply src/db/migrations as admin."
          );
        }
        console.warn("[seed] DDL skipped (limited DB user); tables already exist.");
      }
      await bootstrapAccounts();
      await rebrandLegacyData();

      // Seed default UPI Payment Settings if not already present
      const settingsCheck = await db.execute(sql.raw(`SELECT COUNT(*)::int AS cnt FROM settings`));
      if ((settingsCheck.rows[0]?.cnt ?? 0) === 0) {
        await db.execute(sql.raw(`
          INSERT INTO settings (key, value) VALUES
            ('upi_id', 'set-your-upi@bank'),
            ('display_name', 'Swalamban Physical Academy'),
            ('bank_account_name', 'Swalamban Physical Academy'),
            ('bank_ifsc', ''),
            ('qr_color', '#4B5320'),
            ('qr_logo_url', 'SPA'),
            ('razorpay_key_id', ''),
            ('razorpay_key_secret', ''),
            ('library_address', ''),
            ('library_phone', '')
          ON CONFLICT (key) DO NOTHING;
        `));

        // Demo-only fix-ups (never touch real payments on a client install)
        if (SEED_DEMO_DATA) {
          await db.execute(sql.raw(`
            UPDATE payments
            SET
              invoice_no = 'INV-2025-' || LPAD(id::text, 4, '0'),
              purpose = CASE
                WHEN hostel_component > 0 THEN 'Library Fee + Hostel Rent'
                WHEN billing_cycle LIKE '%Renewal%' THEN 'Renewal'
                ELSE 'Library Fee'
              END,
              period = 'Mar - Apr 2025',
              utr = CASE WHEN status = 'Paid' THEN '4089112098' || LPAD(id::text, 2, '0') ELSE NULL END,
              qr_payload = 'upi://pay?pa=set-your-upi%40bank&pn=Swalamban%20Physical%20Academy&am=' || amount || '.00&cu=INR&tn=LIB2025-000' || student_id || '_Library_Fee&tr=INV-2025-' || LPAD(id::text, 4, '0')
            WHERE qr_payload IS NULL;
          `));
        }

        if (SEED_DEMO_DATA) {
          await db.execute(sql.raw(`
            INSERT INTO payment_logs (payment_id, action, by_user, ip, details) VALUES
              (1, 'MARKED_PAID', 'Vikramaditya Sen (Super Admin)', '103.21.58.12', 'Verified UPI payment ₹11,100 (UTR: 408911209801) for LIB2025-0001'),
              (2, 'QR_GENERATED', 'Priya Nair (Staff)', '103.21.58.14', 'Generated Dynamic UPI QR ₹8,150 for Ananya Verma (LIB2025-0002)'),
              (9, 'QR_GENERATED', 'Vikramaditya Sen (Super Admin)', '103.21.58.12', 'Generated Renewal UPI QR ₹2,600 for Aarav Sharma (LIB2025-0001)');
          `));
        }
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
            name: "Hall A — AC Study Hall",
            description:
              "Air-conditioned study hall with individual desks.",
            floor: "1st Floor",
            hasAc: true,
            totalCapacity: 16,
          },
          {
            name: "Hall B — Silent Zone",
            description:
              "Silent study zone with individual desks.",
            floor: "2nd Floor",
            hasAc: true,
            totalCapacity: 12,
          },
          {
            name: "Hall C — Open Study Hall",
            description:
              "Naturally ventilated study hall with window seats.",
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

      if (!SEED_DEMO_DATA) {
        for (const seat of seatValues) seat.status = "Available";
      }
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
            type: "Single AC",
            amenities:
              "Single bed, AC, Study table, Wardrobe",
          },
          {
            roomNo: "CR-102",
            floor: "1st Floor Residency",
            capacity: 2,
            rent: 6200,
            type: "Double AC",
            amenities:
              "Two beds, AC, Study desks, Wardrobes",
          },
          {
            roomNo: "CR-201",
            floor: "2nd Floor Residency",
            capacity: 2,
            rent: 6200,
            type: "Double AC",
            amenities:
              "Two beds, AC, Study desks, Wardrobes",
          },
          {
            roomNo: "CR-202",
            floor: "2nd Floor Residency",
            capacity: 3,
            rent: 4800,
            type: "Triple Scholar Suite",
            amenities:
              "Three beds, Study stations, Wardrobes",
          },
          {
            roomNo: "CR-301",
            floor: "3rd Floor Residency",
            capacity: 2,
            rent: 6500,
            type: "Double Terrace AC",
            amenities:
              "Two beds, AC, Study desks, Terrace access",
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

      if (!SEED_DEMO_DATA) {
        for (const bed of bedValues) {
          bed.status = "Available";
          bed.studentId = null;
        }
      }
      const insertedBeds = await db
        .insert(hostelBeds)
        .values(bedValues)
        .returning();

      // 6-10. Sample students, payments, attendance and notifications (demo only)
      if (SEED_DEMO_DATA) {
        // 6. Seed 8 Realistic Students
        const todayStr = new Date().toISOString().split("T")[0];
        const insertedStudents = await db
          .insert(students)
          .values([
            {
              regNo: "LIB2025-0001",
              name: "Aarav Sharma",
              fatherName: "Rajeshwar Sharma",
              mobile: "9876543210",
              email: "aarav.sharma@example.com",
              address: "42, Rajendra Nagar Sector 4, New Delhi",
              examTarget: "UPSC Civil Services (IAS)",
              photoUrl:
                "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80",
              idProofUrl: "AADHAAR-VERIFIED-8841-2910",
              idProofType: "Aadhaar Card",
              shiftId: pass24x7Shift.id,
              seatId: insertedSeats[0].id, // A1
              hostelRoomId: insertedRooms[0].id, // CR-101
              hostelBedId: insertedBeds[0].id, // CR-101-A
              foodPlan: "Full Mess (3 Meals + Evening Tea)",
              securityDeposit: 5000,
              joinDate: "2025-01-05",
              expiryDate: "2025-06-30",
              status: "Active",
            },
            {
              regNo: "LIB2025-0002",
              name: "Ananya Verma",
              fatherName: "Dr. Vivek Verma",
              mobile: "9811223344",
              email: "ananya.verma@example.com",
              address: "B-19, Kalyani Vihar, Civil Lines, Prayagraj",
              examTarget: "NEET PG Medical",
              photoUrl:
                "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=300&auto=format&fit=crop&q=80",
              idProofUrl: "AADHAAR-VERIFIED-7712-9034",
              idProofType: "Medical College ID",
              shiftId: fullDayShift.id,
              seatId: insertedSeats[1].id, // A2
              hostelRoomId: insertedRooms[1].id, // CR-102
              hostelBedId: insertedBeds[1].id, // CR-102-A
              foodPlan: "Full Mess (3 Meals + Evening Tea)",
              securityDeposit: 3000,
              joinDate: "2025-01-12",
              expiryDate: "2025-04-12",
              status: "Expiring Soon",
            },
            {
              regNo: "LIB2025-0003",
              name: "Rohan Deshmukh",
              fatherName: "Prakash Deshmukh",
              mobile: "9765432109",
              email: "rohan.deshmukh@example.com",
              address: "108, Shivaji Park Enclave, Pune",
              examTarget: "CA Final (Group I & II)",
              photoUrl:
                "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80",
              idProofUrl: "ICAI-REG-WRO-059182",
              idProofType: "ICAI Student Card",
              shiftId: morningShift.id,
              seatId: insertedSeats[3].id, // A4
              hostelRoomId: null,
              hostelBedId: null,
              foodPlan: "None",
              securityDeposit: 1000,
              joinDate: "2025-02-01",
              expiryDate: "2025-05-01",
              status: "Active",
            },
            {
              regNo: "LIB2025-0004",
              name: "Meera Nair",
              fatherName: "Suresh Nair",
              mobile: "9845012398",
              email: "meera.nair@example.com",
              address: "Flat 302,Emerald Heights, Indiranagar, Bengaluru",
              examTarget: "UPSC Civil Services (IFS)",
              photoUrl:
                "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=300&auto=format&fit=crop&q=80",
              idProofUrl: "AADHAAR-VERIFIED-5520-1182",
              idProofType: "Aadhaar Card",
              shiftId: fullDayShift.id,
              seatId: insertedSeats[6].id, // A7
              hostelRoomId: insertedRooms[1].id, // CR-102 (Roommate with Ananya)
              hostelBedId: insertedBeds[2].id, // CR-102-B
              foodPlan: "Breakfast + Dinner Plan",
              securityDeposit: 3000,
              joinDate: "2025-01-20",
              expiryDate: "2025-05-20",
              status: "Active",
            },
            {
              regNo: "LIB2025-0005",
              name: "Kabir Singhania",
              fatherName: "Mahendra Singhania",
              mobile: "9928374650",
              email: "kabir.s@example.com",
              address: "14, Malviya Nagar, Jaipur",
              examTarget: "IIT JEE Advanced",
              photoUrl:
                "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=300&auto=format&fit=crop&q=80",
              idProofUrl: "AADHAAR-VERIFIED-3091-4421",
              idProofType: "Aadhaar Card",
              shiftId: eveningShift.id,
              seatId: insertedSeats[8].id, // A9
              hostelRoomId: null,
              hostelBedId: null,
              foodPlan: "None",
              securityDeposit: 1000,
              joinDate: "2025-02-10",
              expiryDate: "2025-04-08",
              status: "Expiring Soon",
            },
            {
              regNo: "LIB2025-0006",
              name: "Divya Rathore",
              fatherName: "Vikramaditya Rathore",
              mobile: "9654321870",
              email: "divya.rathore@example.com",
              address: "77, Arera Colony, Bhopal",
              examTarget: "GATE CS & PSU",
              photoUrl:
                "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=300&auto=format&fit=crop&q=80",
              idProofUrl: "PAN-VERIFIED-DRP9921K",
              idProofType: "College ID + Aadhaar",
              shiftId: pass24x7Shift.id,
              seatId: insertedSeats[12].id, // A13
              hostelRoomId: insertedRooms[2].id, // CR-201
              hostelBedId: insertedBeds[3].id, // CR-201-A
              foodPlan: "Full Mess (3 Meals + Evening Tea)",
              securityDeposit: 4000,
              joinDate: "2025-01-15",
              expiryDate: "2025-07-15",
              status: "Active",
            },
            {
              regNo: "LIB2025-0007",
              name: "Siddharth Joshi",
              fatherName: "Anil Kumar Joshi",
              mobile: "9543216789",
              email: "siddharth.j@example.com",
              address: "23, Gomti Nagar Extension, Lucknow",
              examTarget: "UPPSC / State Judiciary",
              photoUrl:
                "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=300&auto=format&fit=crop&q=80",
              idProofUrl: "AADHAAR-VERIFIED-6102-8843",
              idProofType: "Aadhaar Card",
              shiftId: nightShift.id,
              seatId: insertedSeats[16].id, // B1
              hostelRoomId: null,
              hostelBedId: null,
              foodPlan: "None",
              securityDeposit: 1000,
              joinDate: "2025-02-05",
              expiryDate: "2025-04-05",
              status: "Expiring Soon",
            },
            {
              regNo: "LIB2025-0008",
              name: "Ishita Chatterjee",
              fatherName: "Subhash Chatterjee",
              mobile: "9830112299",
              email: "ishita.c@example.com",
              address: "55, Salt Lake Sector II, Kolkata",
              examTarget: "RBI Grade B / CAT",
              photoUrl:
                "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=300&auto=format&fit=crop&q=80",
              idProofUrl: "AADHAAR-VERIFIED-9081-7231",
              idProofType: "Aadhaar Card",
              shiftId: fullDayShift.id,
              seatId: insertedSeats[18].id, // B3
              hostelRoomId: insertedRooms[3].id, // CR-202
              hostelBedId: insertedBeds[5].id, // CR-202-A
              foodPlan: "Breakfast + Dinner Plan",
              securityDeposit: 2500,
              joinDate: "2025-02-14",
              expiryDate: "2025-06-14",
              status: "Active",
            },
          ])
          .returning();

        // 8. Seed Payments (Combined Library + Hostel Billing & Standalone Library Invoices)
        await db.insert(payments).values([
          {
            studentId: insertedStudents[0].id, // Aarav
            amount: 11100,
            libraryComponent: 2600,
            hostelComponent: 8500,
            billingCycle: "Monthly Combined",
            mode: "UPI QR",
            status: "Paid",
            qrRef: "UPI-SWL-2025-88412",
            paidAt: todayStr,
            dueDate: todayStr,
            receiptNo: "RCP-2025-0101",
          },
          {
            studentId: insertedStudents[1].id, // Ananya
            amount: 8150,
            libraryComponent: 1950,
            hostelComponent: 6200,
            billingCycle: "Monthly Combined",
            mode: "UPI QR",
            status: "Pending",
            qrRef: "UPI-SWL-2025-88413",
            paidAt: null,
            dueDate: "2025-04-12",
            receiptNo: "INV-2025-0102",
          },
          {
            studentId: insertedStudents[2].id, // Rohan
            amount: 3300,
            libraryComponent: 3300,
            hostelComponent: 0,
            billingCycle: "Quarterly",
            mode: "UPI",
            status: "Paid",
            qrRef: "RZP-LIVE-9920183",
            paidAt: todayStr,
            dueDate: "2025-05-01",
            receiptNo: "RCP-2025-0103",
          },
          {
            studentId: insertedStudents[3].id, // Meera
            amount: 8150,
            libraryComponent: 1950,
            hostelComponent: 6200,
            billingCycle: "Monthly Combined",
            mode: "UPI QR",
            status: "Paid",
            qrRef: "UPI-SWL-2025-88415",
            paidAt: "2025-03-01",
            dueDate: "2025-04-01",
            receiptNo: "RCP-2025-0104",
          },
          {
            studentId: insertedStudents[4].id, // Kabir
            amount: 1200,
            libraryComponent: 1200,
            hostelComponent: 0,
            billingCycle: "Monthly",
            mode: "UPI QR",
            status: "Overdue",
            qrRef: "UPI-SWL-2025-88416",
            paidAt: null,
            dueDate: "2025-03-10",
            receiptNo: "INV-2025-0105",
          },
          {
            studentId: insertedStudents[5].id, // Divya
            amount: 9100,
            libraryComponent: 2600,
            hostelComponent: 6500,
            billingCycle: "Monthly Combined",
            mode: "PhonePe",
            status: "Paid",
            qrRef: "PPE-SWL-774129",
            paidAt: todayStr,
            dueDate: "2025-04-15",
            receiptNo: "RCP-2025-0106",
          },
          {
            studentId: insertedStudents[6].id, // Siddharth
            amount: 1100,
            libraryComponent: 1100,
            hostelComponent: 0,
            billingCycle: "Monthly",
            mode: "UPI QR",
            status: "Pending",
            qrRef: "UPI-SWL-2025-88418",
            paidAt: null,
            dueDate: "2025-04-05",
            receiptNo: "INV-2025-0107",
          },
          {
            studentId: insertedStudents[7].id, // Ishita
            amount: 6750,
            libraryComponent: 1950,
            hostelComponent: 4800,
            billingCycle: "Monthly Combined",
            mode: "UPI QR",
            status: "Paid",
            qrRef: "UPI-SWL-2025-88419",
            paidAt: "2025-03-05",
            dueDate: "2025-04-05",
            receiptNo: "RCP-2025-0108",
          },
          {
            studentId: insertedStudents[0].id, // Aarav next cycle pending invoice for Student Demo
            amount: 2600,
            libraryComponent: 2600,
            hostelComponent: 0,
            billingCycle: "Monthly Add-on Locker & Renewal",
            mode: "UPI QR",
            status: "Pending",
            qrRef: "UPI-SWL-2025-99001",
            paidAt: null,
            dueDate: "2025-04-15",
            receiptNo: "INV-2025-0109",
          },
        ]);

        // 9. Seed Today's Attendance Logs
        await db.insert(attendance).values([
          {
            studentId: insertedStudents[0].id,
            checkIn: "06:12 AM",
            checkOut: null,
            date: todayStr,
            method: "QR Scan",
            seatNumber: "A1",
          },
          {
            studentId: insertedStudents[1].id,
            checkIn: "06:28 AM",
            checkOut: "01:45 PM",
            date: todayStr,
            method: "QR Scan",
            seatNumber: "A2",
          },
          {
            studentId: insertedStudents[2].id,
            checkIn: "06:40 AM",
            checkOut: "02:00 PM",
            date: todayStr,
            method: "QR Scan",
            seatNumber: "A4",
          },
          {
            studentId: insertedStudents[3].id,
            checkIn: "07:05 AM",
            checkOut: null,
            date: todayStr,
            method: "QR Scan",
            seatNumber: "A7",
          },
          {
            studentId: insertedStudents[5].id,
            checkIn: "07:30 AM",
            checkOut: null,
            date: todayStr,
            method: "QR Scan",
            seatNumber: "A13",
          },
          {
            studentId: insertedStudents[7].id,
            checkIn: "08:15 AM",
            checkOut: null,
            date: todayStr,
            method: "Reception Desk",
            seatNumber: "B3",
          },
        ]);

        // 10. Seed Notifications
        await db.insert(notifications).values([
          {
            studentId: insertedStudents[0].id,
            title: "Combined Renewal Add-on Invoice Generated",
            message:
              "Your locker & cabin extension invoice INV-2025-0109 for ₹2,600 is available for instant UPI QR payment.",
            type: "FEE_DUE",
            read: false,
          },
          {
            studentId: insertedStudents[0].id,
            title: "Morning Entry Verified via QR",
            message:
              "Checked into Hall A — Seat A1 at 06:12 AM today. Have a productive UPSC study session!",
            type: "ATTENDANCE",
            read: false,
          },
          {
            studentId: insertedStudents[1].id,
            title: "Membership Expiry Reminder (7 Days Left)",
            message:
              "Dear Ananya, your Full Day Executive + Hostel CR-102 plan expires on 12 Apr 2025. Renew now to retain Seat A2.",
            type: "EXPIRY_WARNING",
            read: false,
          },
          {
            studentId: insertedStudents[4].id,
            title: "Overdue Fee Notice — Seat A9",
            message:
              "Dear Kabir, your monthly fee of ₹1,200 is overdue. Please scan the UPI QR in your dashboard or visit Reception.",
            type: "FEE_DUE",
            read: false,
          },
          {
            studentId: null,
            title: "New Online Admission — Ishita Chatterjee",
            message:
              "LIB2025-0008 allotted Seat B3 (Hall B) + Bed CR-202-A. Combined fee ₹6,750 collected via UPI QR.",
            type: "ADMISSION",
            read: false,
          },
        ]);
      }

      isInitialized = true;
    } catch (err) {
      console.error("Database seed error:", err);
      initPromise = null;
      throw err;
    }
  })();

  return initPromise;
}
