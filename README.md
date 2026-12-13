# Swalamban Library

Academy management system — admissions, seat/hostel allotment, fee collection, UPI QR payments, receipts, and student portal.

## Stack
- Next.js (App Router), TypeScript, Tailwind CSS
- Drizzle ORM + PostgreSQL
- NextAuth.js (Google OAuth + email/password)

## Setup
1. Copy `.env.example` to `.env` and fill in values.
2. `npm install`
3. `npx drizzle-kit push`
4. `npm run dev`

See `docs/OPERATIONS.md` for deployment and backup steps.