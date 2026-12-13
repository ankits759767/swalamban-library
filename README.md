# Swalamban Physical Academy — corrected project

A complete Next.js 16 / PostgreSQL library and hostel management application, corrected from commit `72362640837b8dbcdcc28c5a83dde6c3f194b6f6` of `ankits759767/swalamban-library`.

## Quick start

Requirements: Node.js 22+, PostgreSQL 15+ (16 recommended), npm.

1. Extract the ZIP. The project is at its root; no nested `ankit/ankit` folder.
2. Run `npm ci`.
3. Copy `.env.example` to `.env` and configure `DATABASE_URL`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, and the initial admin email/password. Never commit `.env`.
4. Run `npm run dev`, or `npm run build && npm start` for production.
5. Open the public website at `/`. Sign in at `/login`; admission is at `/admission`.

The application creates required tables and sample halls/shifts/rooms on first request. For an existing database, back it up first. Run `npm run setup` for interactive PostgreSQL/admin setup on Windows or Linux.

## What is fixed

- Concurrent payment settlement uses database row locks and one atomic transaction; duplicate requests return 409.
- UPI settlement requires the actual 12-digit UTR; no fabricated/sample references. UTR uniqueness is enforced.
- Invoice/receipt numbering uses PostgreSQL-generated IDs, not row counts.
- Public admissions reserve seats/beds for 30 minutes and remain Pending; expired holds release automatically on catalog/state access or via cron.
- Duplicate email/mobile applications and duplicate UTR claims are rejected.
- Email verification and password reset use expiring, single-use hashed tokens and SMTP delivery.
- Staff can explicitly verify identity; student role assignment requires a verified email matching exactly one admission.
- Receipt responses mask ID proof for students/co-admins. Photo uploads allow PNG/JPEG only, under 300 KB.
- Manual UPI verification and manual refund recording are clearly labeled. No gateway/webhook claims remain.
- Camera QR attendance is implemented with ZXing; manual registration entry remains available.
- Public landing is the default. Login/admission/dashboard routes, sitemap and privacy page are provided.
- Lint errors/warnings and dependency advisories resolved; CI and regression tests included.

## Payment behavior

Supported: direct UPI QR, staff-confirmed UPI/PhonePe, cash, card and bank references. Configure the academy's real UPI ID, display name, address and phone in Payment Settings. The default `set-your-upi@bank` cannot be used to create invoices.

Staff must verify the actual transfer in the bank/UPI app, then enter the real 12-digit UTR. Cash can be recorded without UTR. Refunds are **manual records only**: transfer money outside the app and enter the actual refund reference. No Razorpay API, automatic reconciliation or automated WhatsApp delivery is included.

## Email / Google configuration

Email verification and password reset use SMTP. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM`. Port 465 enables TLS; 587 uses STARTTLS. Without SMTP, the UI explicitly reports unavailable email delivery and staff identity verification remains available.

Google OAuth is optional. Configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and add `${NEXTAUTH_URL}/api/auth/callback/google` as an authorized redirect URI. Google login has not been tested against real credentials in this audit.

## Reservation cleanup

Public catalog/state requests expire holds older than 30 minutes. Optionally configure a cron job to call `GET /api/reservations` every 5 minutes with `Authorization: Bearer <CRON_SECRET>`. Staff can cancel a pending reservation via `DELETE /api/reservations?studentId=<id>`.

## Validation

- `npx next typegen`
- `npm exec tsc -- --noEmit --pretty false`
- `npm run lint`
- `npm audit`
- `npm run build`
- `npm test` (requires a separate test database and Chromium; see below)

For regression tests, create an empty `swalamban_fixed_test` database, set `TEST_DATABASE_URL`, run `npx playwright install --with-deps chromium`, then `npm test`. The test starts an isolated production server on port 3102 and a local SMTP capture server on 2525; both are stopped afterwards. It uses synthetic data only.

## Production handover

1. Use a managed PostgreSQL database and an owner account for first-time schema creation.
2. Set HTTPS `NEXTAUTH_URL`, strong `NEXTAUTH_SECRET`, real UPI details and SMTP credentials.
3. Create the initial SUPER_ADMIN through environment/setup; never use demo credentials.
4. Configure Google OAuth only if required; verify the real redirect URI and account flow.
5. Run a backup/restore drill. `docs/OPERATIONS.md` contains backup instructions.
6. Verify real UPI settlement manually with a small amount and confirm the actual UTR.
7. Train staff on pending reservations, manual verification, refunds and identity approval.
8. Review privacy/retention requirements for ID proof data before collecting real customer data.

The corrected ZIP excludes `.env`, node_modules, `.next`, artifacts and Git history. Source changes are local; the original GitHub repository is not pushed or modified.
