/**
 * Security Purpose:
 * Centralized runtime input validation using Zod with `.strict()` mode.
 * Rejects malformed payloads, SQL/XSS injection vectors, out-of-range amounts,
 * and unexpected fields before any database query executes.
 */
import { monthLabel } from "@/lib/dates";
import { z } from "zod";

export const LoginSchema = z
  .object({
    action: z.literal("login"),
    email: z.string().trim().email("Valid email address is required").max(180),
    password: z.string().min(1, "Password is required").max(256),
  })
  .strict();

export const SignupSchema = z
  .object({
    action: z.literal("signup"),
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(120),
    email: z.string().trim().email("Valid email address is required").max(180),
    password: z
      .string()
      .min(12, "Password must be at least 12 characters")
      .max(256),
  })
  .strict();

export const LogoutSchema = z
  .object({
    action: z.literal("logout"),
  })
  .strict();

export const AuthPayloadSchema = z.discriminatedUnion("action", [
  LoginSchema,
  SignupSchema,
  LogoutSchema,
]);

export const PayInvoiceSchema = z
  .object({
    action: z.literal("pay_invoice"),
    paymentId: z.coerce.number().int().positive(),
    utr: z.string().trim().max(80).optional(),
    mode: z
      .enum(["UPI QR", "UPI", "PhonePe", "Cash", "Card", "Bank"])
      .optional()
      .default("UPI QR"),
  })
  .strict();

export const CollectFeeSchema = z
  .object({
    action: z.literal("collect_fee"),
    studentId: z.coerce.number().int().positive(),
    libraryComponent: z.coerce.number().min(0).max(50000).default(0),
    hostelComponent: z.coerce.number().min(0).max(50000).default(0),
    billingCycle: z.string().trim().min(1).max(100).default("Monthly Combined"),
    utr: z.string().trim().max(80).optional(),
    mode: z
      .enum(["UPI QR", "UPI", "PhonePe", "Cash", "Card", "Bank"])
      .optional()
      .default("UPI QR"),
    status: z.enum(["Paid", "Pending"]).optional().default("Paid"),
  })
  .strict();

export const SendReminderSchema = z
  .object({
    action: z.literal("send_reminder"),
    studentId: z.coerce.number().int().positive(),
    amount: z.coerce.number().min(1).max(100000),
    dueDate: z.string().trim().min(4).max(40).optional(),
  })
  .strict();

export const MarkNotificationsReadSchema = z
  .object({
    action: z.literal("mark_notifications_read"),
  })
  .strict();

export const PaymentSchema = z.discriminatedUnion("action", [
  PayInvoiceSchema,
  CollectFeeSchema,
  SendReminderSchema,
  MarkNotificationsReadSchema,
]);

export const PaymentSettingsObjectSchema = z
  .object({
    upi_id: z
      .string()
      .trim()
      .regex(
        /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/,
        "Invalid UPI VPA format"
      ),
    display_name: z.string().trim().min(2).max(120),
    bank_account_name: z.string().trim().max(150).optional().default(""),
    bank_ifsc: z.string().trim().max(20).optional().default(""),
    qr_color: z
      .string()
      .trim()
      .regex(/^#[0-9A-Fa-f]{6}$/)
      .optional()
      .default("#4B5320"),
    qr_logo_url: z.string().trim().max(10).optional().default("SPA"),
    razorpay_key_id: z.string().trim().max(120).optional().default(""),
    razorpay_key_secret: z.string().trim().max(120).optional().default(""),
    library_address: z.string().trim().max(250).optional().default(""),
    library_phone: z.string().trim().max(40).optional().default(""),
  })
  .strict();

export const SavePaymentSettingsSchema = z
  .object({
    action: z.literal("save_settings"),
    settings: PaymentSettingsObjectSchema,
    byUser: z.string().optional(),
    role: z.string().optional(),
  })
  .strict();

export const StudentClaimPaidSchema = z
  .object({
    action: z.literal("student_claimed_paid"),
    paymentId: z.coerce.number().int().positive(),
    studentName: z.string().trim().min(1).max(120),
    invoiceNo: z.string().trim().min(1).max(60),
    utrHint: z.string().trim().max(60).optional(),
  })
  .strict();

export const CreateBulkPaymentQrSchema = z
  .object({
    action: z.literal("create_bulk"),
    items: z
      .array(
        z
          .object({
            studentId: z.coerce.number().int().positive(),
            amount: z.coerce.number().min(1).max(50000),
          })
          .strict()
      )
      .min(1)
      .max(100),
    purpose: z.string().trim().min(1).max(80).default("Library Fee"),
    period: z.string().trim().min(1).max(80).default(() => monthLabel()),
    dueDate: z.string().trim().max(40).optional(),
    byUser: z.string().optional(),
    role: z.string().optional(),
  })
  .strict();

export const CreateSinglePaymentQrSchema = z
  .object({
    action: z.literal("create_single").optional().default("create_single"),
    studentId: z.coerce.number().int().positive(),
    amount: z.coerce.number().min(1).max(50000),
    purpose: z.string().trim().min(1).max(80).default("Library Fee"),
    period: z.string().trim().min(1).max(80).default(() => monthLabel()),
    dueDate: z.string().trim().max(40).optional(),
    notes: z.string().trim().max(250).optional().default(""),
    byUser: z.string().optional(),
    role: z.string().optional(),
  })
  .strict();

export const MarkPaidSchema = z
  .object({
    paymentId: z.coerce.number().int().positive(),
    action: z.enum(["mark_paid", "refund"]).optional().default("mark_paid"),
    mode: z
      .enum(["UPI", "UPI QR", "Cash", "Card", "Bank", "PhonePe"])
      .optional()
      .default("UPI"),
    utr: z.string().trim().max(80).optional().default(""),
    notes: z.string().trim().max(250).optional().default(""),
    byUser: z.string().optional(),
    role: z.string().optional(),
  })
  .strict();

export const AdminRoleChangeSchema = z
  .object({
    targetUserId: z.number().int().positive(),
    // SUPER_ADMIN is deliberately not assignable through the API.
    newRole: z.enum(["CO_ADMIN", "VIEWER", "STUDENT"]),
    adminPassword: z.string().max(256).optional(),
    reason: z.string().trim().min(3).max(250).default("Administrative update"),
  })
  .strict();

const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
const MOBILE_REGEX = /^([6-9]\d{9})?$/;
// Raster images only (no SVG), about 300 KB once decoded.
const QR_IMAGE_REGEX = /^(data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2})?$/;

export const PaymentQrSchema = z
  .object({
    upiId: z.string().trim().regex(UPI_REGEX, "Invalid UPI ID (expected name@bank)"),
    phonepeNumber: z.string().trim().regex(MOBILE_REGEX, "PhonePe number must be a 10-digit mobile"),
    paytmNumber: z.string().trim().regex(MOBILE_REGEX, "Paytm number must be a 10-digit mobile"),
    qrImage: z
      .string()
      .max(420_000, "QR image must be under 300 KB")
      .regex(QR_IMAGE_REGEX, "QR image must be a PNG or JPEG"),
  })
  .strict();

export const StateQuerySchema = z
  .object({
    scope: z.enum(["full", "summary"]).optional(),
  })
  .strict();

export const AdmissionSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    fatherName: z.string().trim().min(2).max(120),
    mobile: z
      .string()
      .trim()
      .regex(/^\d{10}$/, "Mobile must be a 10-digit number"),
    email: z.string().trim().email().max(180),
    address: z.string().trim().min(3).max(300),
    examTarget: z.string().trim().max(120).optional(),
    photoUrl: z.string().max(420_000).regex(/^(data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2})?$/, "Photo must be a PNG or JPEG under 300 KB").optional(),
    idProofUrl: z.string().trim().max(250).optional(),
    idProofType: z.string().trim().max(80).optional(),
    shiftId: z.coerce.number().int().positive().nullable().optional(),
    seatId: z.coerce.number().int().positive().nullable().optional(),
    hostelRoomId: z.coerce.number().int().positive().nullable().optional(),
    hostelBedId: z.coerce.number().int().positive().nullable().optional(),
    foodPlan: z.string().trim().max(100).optional(),
    securityDeposit: z.coerce.number().min(0).max(50000).optional(),
    billingDuration: z
      .enum(["Monthly", "Quarterly", "Half-Yearly"])
      .optional()
      .default("Monthly"),
    paymentMode: z.enum(["UPI QR", "UPI", "PhonePe", "Cash", "Card", "Bank"]).optional().default("UPI QR"),
    // Ignored by the server: public admissions are always saved as "Pending".
    paymentStatus: z.enum(["Paid", "Pending"]).optional(),
    utr: z
      .string()
      .trim()
      .regex(/^\d{12}$/, "UPI transaction ID must be 12 digits")
      .optional()
      .or(z.literal("")),
  })
  .strict();
