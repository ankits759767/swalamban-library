export type UserRole = "SUPER_ADMIN" | "CO_ADMIN" | "VIEWER" | "STUDENT";

export interface PaymentQrSettings {
  upiId: string;
  phonepeNumber: string;
  paytmNumber: string;
  qrImage: string; // uploaded PNG/JPEG data URL, or "" to auto-generate
}

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  studentId: number | null;
}

export interface HallItem {
  id: number;
  name: string;
  description: string;
  floor: string;
  hasAc: boolean;
  totalCapacity: number;
}

export interface ShiftItem {
  id: number;
  name: string;
  startTime: string;
  endTime: string;
  price: number;
  totalSeats: number;
}

export interface SeatItem {
  id: number;
  hallId: number;
  seatNumber: string;
  type: string; // 'AC' | 'Non-AC' | 'Window' | 'Cabin'
  status: string; // 'Available' | 'Occupied' | 'Reserved' | 'Maintenance'
}

export interface StudentItem {
  id: number;
  regNo: string;
  name: string;
  fatherName: string;
  mobile: string;
  email: string;
  address: string;
  examTarget: string | null;
  photoUrl: string;
  idProofUrl: string;
  idProofType: string;
  shiftId: number | null;
  seatId: number | null;
  hostelRoomId: number | null;
  hostelBedId: number | null;
  foodPlan: string | null;
  securityDeposit: number | null;
  joinDate: string;
  expiryDate: string;
  status: string;
}

export interface FeePlanItem {
  id: number;
  shiftId: number;
  duration: string;
  amount: number;
  discountLabel: string | null;
}

export interface PaymentItem {
  id: number;
  studentId: number;
  invoiceNo?: string;
  amount: number;
  purpose?: string;
  period?: string;
  libraryComponent: number;
  hostelComponent: number;
  billingCycle: string;
  mode: string;
  status: string; // 'Paid' | 'Pending' | 'Overdue' | 'Refunded'
  utr?: string | null;
  qrRef: string;
  qrPayload?: string | null;
  paidAt: string | null;
  dueDate: string;
  receiptNo: string;
  markedBy?: string | null;
  notes?: string | null;
  createdAt?: string;
}

export interface PaymentSettingsMap {
  upi_id: string;
  display_name: string;
  bank_account_name: string;
  bank_ifsc: string;
  qr_color: string;
  qr_logo_url: string;
  razorpay_key_id: string;
  razorpay_key_secret: string;
  library_address: string;
  library_phone: string;
}

export interface PaymentLogItem {
  id: number;
  paymentId: number | null;
  action: string;
  byUser: string;
  ip: string;
  details: string | null;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  actorId: number | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeState: string | null;
  afterState: string | null;
  ip: string;
  userAgent: string | null;
  createdAt: string;
}

export interface AttendanceItem {
  id: number;
  studentId: number;
  checkIn: string;
  checkOut: string | null;
  date: string;
  method: string;
  seatNumber: string | null;
}

export interface HostelRoomItem {
  id: number;
  roomNo: string;
  floor: string;
  capacity: number;
  rent: number;
  type: string;
  amenities: string;
}

export interface HostelBedItem {
  id: number;
  roomId: number;
  bedNo: string;
  status: string; // 'Available' | 'Occupied' | 'Reserved' | 'Maintenance'
  studentId: number | null;
}

export interface NotificationItem {
  id: number;
  studentId: number | null;
  title: string;
  message: string;
  type: string;
  read: boolean;
  createdAt: string;
}

export interface DashboardStats {
  totalStudents: number;
  activeSeats: number;
  occupiedSeats: number;
  reservedSeats: number;
  availableSeats: number;
  maintenanceSeats: number;
  todaysCollection: number;
  totalRevenueCollected: number;
  pendingFees: number;
  expiringMemberships: number;
  occupiedBeds: number;
  totalBeds: number;
}

export interface AppStateData {
  halls: HallItem[];
  shifts: ShiftItem[];
  seats: SeatItem[];
  students: StudentItem[];
  feePlans: FeePlanItem[];
  payments: PaymentItem[];
  paymentSettings: PaymentSettingsMap;
  paymentLogs: PaymentLogItem[];
  auditLogs?: AuditLogItem[];
  attendance: AttendanceItem[];
  hostelRooms: HostelRoomItem[];
  hostelBeds: HostelBedItem[];
  notifications: NotificationItem[];
  users: SessionUser[];
  stats: DashboardStats;
  charts: {
    monthlyRevenue: Array<{
      month: string;
      library: number;
      hostel: number;
      total: number;
    }>;
    admissionsTrend: Array<{
      month: string;
      admissions: number;
      hostelMoveIns: number;
    }>;
    seatOccupancy: Array<{
      label: string;
      value: number;
      color: string;
    }>;
  };
}
