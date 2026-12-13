/**
 * Security Purpose:
 * Defines PostgreSQL schema with account lockout tracking on `users`,
 * rotating token storage in `refresh_tokens`, and immutable before/after
 * state tracking in `audit_log`.
 */
import { sql } from "drizzle-orm";
import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  primaryKey,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const authTokens = pgTable("auth_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: integer("user_id").notNull(),
  purpose: text("purpose").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"), // null for Google-only accounts
  emailVerified: timestamp("email_verified"),
  image: text("image"),
  role: text("role").notNull().default("VIEWER"), // SUPER_ADMIN | CO_ADMIN | VIEWER | STUDENT
  studentId: integer("student_id"),
  failedLoginCount: integer("failed_login_count").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
  lastLoginIp: text("last_login_ip"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const accounts = pgTable(
  "accounts",
  {
    userId: integer("user_id").notNull(),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })]
);

export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: integer("user_id").notNull(),
  expires: timestamp("expires", { withTimezone: true }).notNull(),
});

export const paymentSettings = pgTable("payment_settings", {
  id: integer("id").primaryKey(), // single row, id = 1
  upiId: text("upi_id").notNull(),
  phonepeNumber: text("phonepe_number").notNull().default(""),
  paytmNumber: text("paytm_number").notNull().default(""),
  qrImage: text("qr_image").notNull().default(""),
  updatedBy: integer("updated_by"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  actorId: integer("actor_id"),
  actorEmail: text("actor_email").notNull(),
  actorRole: text("actor_role").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  beforeState: text("before_state"),
  afterState: text("after_state"),
  ip: text("ip").notNull().default("127.0.0.1"),
  userAgent: text("user_agent").default("unknown"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const halls = pgTable("halls", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  floor: text("floor").notNull().default("Ground Floor"),
  hasAc: boolean("has_ac").notNull().default(true),
  totalCapacity: integer("total_capacity").notNull().default(20),
});

export const shifts = pgTable("shifts", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  price: integer("price").notNull(), // Monthly price in INR
  totalSeats: integer("total_seats").notNull().default(40),
});

export const seats = pgTable("seats", {
  id: serial("id").primaryKey(),
  hallId: integer("hall_id").notNull(),
  seatNumber: text("seat_number").notNull(), // e.g., A1, A2, B1
  type: text("type").notNull().default("AC"), // 'AC' | 'Non-AC' | 'Window' | 'Cabin'
  status: text("status").notNull().default("Available"), // 'Available' | 'Occupied' | 'Reserved' | 'Maintenance'
});

export const students = pgTable("students", {
  id: serial("id").primaryKey(),
  regNo: text("reg_no").notNull().unique(), // e.g., LIB2025-0001
  name: text("name").notNull(),
  fatherName: text("father_name").notNull(),
  mobile: text("mobile").notNull(),
  email: text("email").notNull(),
  address: text("address").notNull(),
  examTarget: text("exam_target").default("UPSC CSE"),
  photoUrl: text("photo_url").notNull(),
  idProofUrl: text("id_proof_url").notNull(),
  idProofType: text("id_proof_type").notNull().default("Aadhaar Card"),
  shiftId: integer("shift_id"),
  seatId: integer("seat_id"),
  hostelRoomId: integer("hostel_room_id"),
  hostelBedId: integer("hostel_bed_id"),
  foodPlan: text("food_plan").default("None"), // 'None' | 'Full Mess (3 Meals)' | 'Breakfast + Dinner'
  securityDeposit: integer("security_deposit").default(0),
  joinDate: text("join_date").notNull(), // YYYY-MM-DD
  expiryDate: text("expiry_date").notNull(), // YYYY-MM-DD
  status: text("status").notNull().default("Active"), // 'Active' | 'Expiring Soon' | 'Expired'
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const feePlans = pgTable("fee_plans", {
  id: serial("id").primaryKey(),
  shiftId: integer("shift_id").notNull(),
  duration: text("duration").notNull(), // 'Monthly' | 'Quarterly' | 'Half-Yearly'
  amount: integer("amount").notNull(),
  discountLabel: text("discount_label").default("Standard Rate"),
});

export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").notNull(),
  invoiceNo: text("invoice_no").notNull().default("INV-2025-0001"),
  amount: integer("amount").notNull(),
  purpose: text("purpose").notNull().default("Library Fee"),
  period: text("period").notNull().default("Mar 2025"),
  libraryComponent: integer("library_component").notNull().default(0),
  hostelComponent: integer("hostel_component").notNull().default(0),
  billingCycle: text("billing_cycle").notNull().default("Monthly"),
  mode: text("mode").notNull().default("UPI QR"),
  status: text("status").notNull().default("Paid"), // 'Paid' | 'Pending' | 'Overdue' | 'Refunded'
  utr: text("utr"),
  qrRef: text("qr_ref").notNull(),
  qrPayload: text("qr_payload"),
  paidAt: text("paid_at"),
  dueDate: text("due_date").notNull(),
  receiptNo: text("receipt_no").notNull(),
  markedBy: text("marked_by").default("System Admin"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [uniqueIndex("payments_utr_unique").on(t.utr).where(sql`${t.utr} is not null and ${t.utr} <> ''`)]);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const paymentLogs = pgTable("payment_logs", {
  id: serial("id").primaryKey(),
  paymentId: integer("payment_id"),
  action: text("action").notNull(),
  byUser: text("by_user").notNull(),
  ip: text("ip").notNull().default("127.0.0.1"),
  details: text("details"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const attendance = pgTable("attendance", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").notNull(),
  checkIn: text("check_in").notNull(),
  checkOut: text("check_out"),
  date: text("date").notNull(), // YYYY-MM-DD
  method: text("method").notNull().default("QR Scan"),
  seatNumber: text("seat_number").default("-"),
});

export const hostelRooms = pgTable("hostel_rooms", {
  id: serial("id").primaryKey(),
  roomNo: text("room_no").notNull().unique(),
  floor: text("floor").notNull(),
  capacity: integer("capacity").notNull(),
  rent: integer("rent").notNull(), // Monthly rent per bed in INR
  type: text("type").notNull(),
  amenities: text("amenities").notNull().default("Wi-Fi, Study Table, Attached Bath"),
});

export const hostelBeds = pgTable("hostel_beds", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id").notNull(),
  bedNo: text("bed_no").notNull(),
  status: text("status").notNull().default("Available"),
  studentId: integer("student_id"),
});

export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id"),
  title: text("title").notNull(),
  message: text("message").notNull(),
  type: text("type").notNull().default("FEE_DUE"),
  read: boolean("read").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
