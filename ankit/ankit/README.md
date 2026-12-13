# CrystalDesk Sanctuary — Private Library & Executive Hostel Management SaaS

A production-ready **Private Study Library & Hostel Residency Management Cloud** built with **Next.js (App Router)**, **PostgreSQL**, **Drizzle ORM**, **Tailwind CSS**, **Framer Motion**, **`qrcode`**, and **`jspdf`**.

---

## 🎨 "Water Crystal" Design System
- **Base Canvas Gradient**: `#E0F7FA → #B2EBF2 → #80DEEA` (Light Mode) & Deep Abyssal Crystal (`#071921 → #0D313F` in Dark Mode)
- **Primary Accents**: Deep Aqua (`#00838F`) & Sanctuary Teal (`#00695C`)
- **Frosted Glass Cards**: `backdrop-filter: blur(18px)`, specular white borders, and water-ripple hover transitions.
- **Typography**: `Poppins` (Headings), `Inter` (UI Body), and `JetBrains Mono` (Registration Numbers, Seat Codes, UPI References).

---

## 👤 Roles & Sign-in
Sign in with Google or email/password. New accounts are always `VIEWER` (read-only).
Roles: `SUPER_ADMIN`, `CO_ADMIN`, `VIEWER`, `STUDENT`. There are no demo accounts.

**Setup:** run `npm run setup`; for Google sign-in, add the Google credentials to `.env`.
**Existing database:** run `psql "$PG_ADMIN_URL" -f src/db/migrations/0003_auth_rbac_qr.sql` (use an owner account).

---

## 🚀 Key Modules
1. **Public Landing Page & 5-Step Online Admission Form**:
   - Step 1: Personal & KYC Photo/ID Upload → Step 2: Contact & Optional Hostel Bed → Step 3: Shift & Live Visual Seat Picker → Step 4: Dynamic UPI QR Payment → Step 5: Auto-generated `LIB2025-XXXX` Registration No + Scannable QR + Printable A6 ID Card PDF.
2. **Customizable Seat, Hall & Shift Engine**:
   - Create/Delete Study Halls, Custom Shifts (with custom timing & monthly/quarterly/half-yearly pricing), and numbered Seats (`AC`, `Non-AC`, `Window`, `Cabin`).
   - Visual color-coded grid (`🟢 Available`, `🔴 Occupied`, `🟡 Reserved`, `⚪ Maintenance`) with click-to-allot drawer.
3. **Fees + Dynamic UPI QR Payment System**:
   - Combined Library Fee + Hostel Rent billing, dynamic amount-locked UPI QR codes (`upi://pay?...`), Official PDF Receipt generator (`jspdf`), WhatsApp-ready receipt sharing, and 1-click Fee Due Reminders.
4. **3-in-1 Multi-Purpose QR Hub**:
   - **Student ID Card QR** with Printable A6 PDF generator (`105mm × 148mm`).
   - **Attendance QR Scanner & Gate Log** with real-time check-in/check-out timestamps.
   - **Dynamic Payment UPI QR Generator**.
5. **Hostel Management Module**:
   - Single/Double/Triple room management, visual bed allotment grid, roommate pairing info, mess/food plans, security deposit tracking, and combined billing.
6. **Student Dashboard**:
   - Personal digital ID card, QR code, seat & shift info, renewal countdown, "My Fees" instant QR payment, attendance log, and notifications.

---

## 🛠️ Local Setup
Needs Node.js 20.9+ and PostgreSQL.

```bash
npm install
npm run setup            # asks 3 questions, creates the database, writes .env
npm run dev              # http://localhost:3000
```

On Windows, install PostgreSQL first and keep the project outside OneDrive (for example `C:\projects`).
Forgot the admin password? Run `npm run setup` again.

Tables are created on first run. If `DATABASE_URL` points at an existing database, back it up first:
the app upgrades it on startup. Production: `npm run build && npm start`.
