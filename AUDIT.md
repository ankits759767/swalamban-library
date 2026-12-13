# Swalamban Library — Original Audit (historical, pre-fix)

> This report records the original findings. Current fixes and verification are in `FIXES.md`.

## Verdict: NOT READY for production handover

Repository: https://github.com/ankits759767/swalamban-library

Audited commit: `72362640837b8dbcdcc28c5a83dde6c3f194b6f6` (`main`)

Actual source: `ankit/ankit/`

Scope: isolated clone, local PostgreSQL, synthetic users/admissions, production build, API tests and Chromium desktop/mobile smoke checks. The original GitHub repository was not modified. This is not a penetration test or production certification.

## Executive summary

Project ka foundation useful hai: Next.js 16.5.1, React 19.3.1, PostgreSQL/Drizzle, admission, seats/shifts, hostel, fees/UPI QR, receipts, attendance aur student portal modules present hain. Server-side RBAC, CSRF, bcrypt, session revocation aur viewer/student scoping implement kiye gaye hain.

Lekin **client ko abhi production-ready kehkar dena safe nahi hai**. Concurrent payment settlement reproducibly duplicate hota hai. Email-only student onboarding incomplete hai, aur payment UI ke kuch claims implementation se zyada hain.

## Verification results

| Check | Result | Evidence |
|---|---|---|
| `npm ci` | PASS | 480 packages installed from lockfile |
| `npx next typegen` | PASS | Route types generated |
| `npm exec tsc -- --noEmit --pretty false` | PASS | No TypeScript errors |
| `npm run build` without env | FAIL | `DATABASE_URL is required` at page-data collection |
| `DATABASE_URL=… npm run build` | PASS | 17 static pages; 17 routes listed; build completes |
| `npm run lint` | FAIL | 8 errors, 17 warnings |
| `npm audit` (target repo) | 4 moderate | esbuild / @esbuild-kit / drizzle-kit chain; 0 high/critical |
| Isolated runtime/browser assertions | 24/25 PASS | 1 failure: concurrent settlement 200/200 |
| Desktop & mobile browser | PASS | 1440×1000 and 390×844; no horizontal overflow or uncaught JS errors |
| Public navigation / admission UI | PASS | Public Website and Online Admission Form open |
| Login/signup/RBAC/CSRF | PASS | Viewer role enforced; unauth state 401; role mutation 403; missing CSRF 403 |
| Public admission | PASS | Public cannot mark itself Paid; pending fee saved; duplicate seat 409 |
| Sequential settlement / receipt | PASS | Admin mark-paid 200; repeat 409; receipt details 200 |
| Email-only STUDENT promotion | GAP CONFIRMED | 409: Google-verified account required |
| Concurrent settlement | FAIL | Same invoice, two parallel mark-paid requests both return 200 |
| Google OAuth live flow | NOT TESTED | Real Google credentials/account not supplied |
| Real UPI/Razorpay payment | NOT TESTED | No real transaction attempted; no webhook implementation found |
| Production hosting / backup restore | NOT TESTED | No live domain or production backup supplied |

## Critical / high-priority findings

### F01 — CRITICAL: concurrent settlement is not atomic

Source: `ankit/ankit/src/app/api/payment/mark-paid/route.ts:49–61,137–170`

The Paid check happens outside the transaction. Both simultaneous requests can read Pending and then both update the invoice, insert logs and notifications, and return success. Isolated test: HTTP `200 / 200` for the same invoice. Expected: one 200 and one 409.

Fix: row lock or conditional update inside a transaction; idempotency key; unique UTR constraint; regression test for parallel requests.

### F02 — HIGH: email-only students cannot access student portal

Source: `ankit/ankit/src/app/api/admin/users/role/route.ts:43–53`

Signup creates VIEWER, but promotion to STUDENT requires `emailVerified` and a matching student record. Email/password signup never sets emailVerified. No email-verification/password-reset flow was found. Runtime promotion returned HTTP 409: “STUDENT needs a Google-verified account”. Google account linking also clears a prior unverified password.

Fix: implement email verification or explicit staff-approved identity verification; add password reset and explain account linking.

### F03 — HIGH: unpaid admissions occupy seats indefinitely

Source: `ankit/ankit/src/app/api/admissions/route.ts:173–205,235–284`

Public admission ignores `paymentStatus=Paid` and correctly saves payment Pending, but marks student Active and seat/bed Occupied immediately. No hold expiry, cancellation or automatic release was found. A spammer can occupy inventory without paying.

Fix: reserved/expiry state, release job, admin cancellation, duplicate email/mobile checks and abuse controls.

### F04 — HIGH: payment feature claims exceed implementation

Source: `ankit/ankit/src/components/payment/PaymentSettingsView.tsx:370–380`; `src/app/api/payment/mark-paid/route.ts:64–134`

UI says Razorpay keys enable webhook auto-reconciliation, but no gateway order/webhook/refund API integration exists. Refund only changes a DB status. WhatsApp uses manual `wa.me` links, not automated delivery. The public admission copy promises instant QR/fee receipt delivery, but no email/SMS service was found.

Fix: label manual UPI verification/refund clearly, or implement signed webhooks, reconciliation, refunds and delivery tracking.

### F05 — HIGH: fabricated UTR and collision-prone numbering

Source: `ankit/ankit/src/app/api/payment/mark-paid/route.ts:151–155`; `src/app/api/payment/create/route.ts:236–239`; `src/db/schema.ts:132–152`

Missing UTR becomes `UTR${Date.now()}`, not a real bank reference. Invoice sequence uses `payments.length+1`; invoice/receipt fields lack unique constraints. Concurrent QR creation can collide.

Fix: require actual UTR for UPI, use a separate cash reference policy, and use DB sequences/unique constraints.

## Other findings

- **F06 — MEDIUM, privacy:** state API masks ID proof for CO_ADMIN, but receipt endpoint returns full student row. Add consistent masking, upload validation and retention policy.
- **F07 — MEDIUM, quality:** lint has 8 `react-hooks/set-state-in-effect` errors and 17 warnings. No application test suite or CI workflow found.
- **F08 — MEDIUM, operations:** root has nested source and tracked ZIP; README path `library-hostel-system-v2` differs from actual `ankit/ankit`. Clean repository layout and document production setup, HTTPS, env, UPI, Google OAuth, backup/restore and monitoring.
- **F09 — LOW, UX/SEO:** default `/` is a login gate; public landing is state-based rather than a dedicated route. Public-first landing and routes are recommended.
- **F10 — LOW, feature clarity:** attendance UI uses manual registration-number entry; camera QR scanner not implemented. WhatsApp reminders are manual links and in-app notifications, not automated delivery.

## Positive controls

- Public admission cannot self-mark Paid; server computes shift/hostel prices.
- PostgreSQL advisory lock serializes public admission seat/bed allocation.
- CSRF tokens checked on mutations; signup role forced to VIEWER.
- Viewer state excludes student/payment records; student state/receipt checks enforce ownership.
- Password hashes use bcrypt; account lockout and server-side session revocation exist.
- Payment settings writes restricted to SUPER_ADMIN.
- No real secrets found in tracked `.env.example`; real `.env` is ignored.

## Handover checklist

1. Fix atomic settlement and duplicate UTR/invoice handling (P0).
2. Complete student verification/onboarding and password recovery (P1).
3. Add reservation expiry/release and abuse controls (P1).
4. Clarify manual UPI/refund or implement real gateway integration (P1).
5. Fix receipt ID masking and data retention (P1).
6. Fix lint and add automated API/browser regression tests + CI (P1/P2).
7. Configure real UPI, Google OAuth, HTTPS/domain and monitoring (P1).
8. Run actual backup/restore drill and owner handover/training (P1).
9. Obtain client acceptance sign-off after re-testing (P2).

## Reproducibility

The audit workspace includes `scripts/audit-target.mjs`. It starts the cloned target on port 3101, uses an isolated `swalamban_audit` database, runs API/browser checks, saves screenshots and JSON evidence under `artifacts/`, and stops the temporary server. It does not modify the target source.

The audit dashboard is separate from the target repository. Its checklist persists per browser in PostgreSQL and localStorage; checking an item records review progress, not a claim that the GitHub code has been fixed.
