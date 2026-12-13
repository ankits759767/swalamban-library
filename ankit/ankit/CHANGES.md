# Auth, roles and payment QR: before → after


## v2: easier local setup
- `npm run setup` asks 3 questions, creates `app_db`, writes `.env`; run it again to reset the admin password.
- `turbopack.root` set in `next.config.ts` (removes the "ignored package-lock.json in home directory" warning).
- Limited DB users: DDL is skipped when the schema already exists (your `seed.ts` change, kept).
- In development, the login screen now says why sign-in failed (wrong DB password, DB missing, DB stopped).

## 0. What was already in place
`handleRoleQuickSwitch()` was already deleted, `sessionUser` already defaulted to `null`,
and the demo-password buttons were already gone from the UI.

## 1. Authentication
| Before | After |
|---|---|
| JWT signed with a hardcoded fallback secret if `JWT_SECRET` was unset (admin sessions forgeable) | Random session token, row in `sessions`; no JWT |
| Email/password only | Google (NextAuth v5) + email/password |
| Seeded `Admin@123` / `Staff@123` / `Student@123`, listed in README | Not seeded; existing ones disabled on startup; first admin comes from env |
| New signup = `STUDENT`, linked to the last student if no email matched (saw their data) | New account = `VIEWER`, linked to nobody |
| `/admin/*`, `/student/*` pages hardcoded `role="SUPER_ADMIN"` in the UI | Role from `/api/auth/me` |
| A student could record attendance for others, claim others' invoices; unlinked student could open any receipt | Ownership checked |

## 2. Roles
| Before | After |
|---|---|
| `SUPER_ADMIN`, `STAFF`, `STUDENT` | `SUPER_ADMIN`, `CO_ADMIN` (was STAFF), `VIEWER`, `STUDENT` (kept for the student portal) |
| `/api/admin/users` could grant `SUPER_ADMIN`; form on dashboard | `/api/admin/users/role` + Users tab; no `SUPER_ADMIN` grant; audited |

## 3. Payment QR
| Before | After |
|---|---|
| One UPI ID, super admin only | "Payment QR Codes" tab: UPI, PhonePe, Paytm, upload or auto QR; co-admin read-only |
| No static scan-to-pay QR | Shown in Fees, QR Hub, student portal and viewer overview |

## Choices that differ from the request
- Drizzle (already used) instead of Prisma; `bcryptjs` (already used) instead of `bcrypt`.
- `STUDENT` is assignable too, only for a Google-verified account whose email matches one student record.
- Password login does not go through NextAuth: its Credentials provider cannot use database sessions.
- Only the session cookie is `SameSite=Strict`; Google's temporary state/PKCE cookies must be `Lax`.
- Linking Google to a self-registered email removes that account's old password (stops pre-registration takeover).

## Deploy
1. `npm install`
2. Fill `.env` from `.env.example`. Google redirect URI: `<NEXTAUTH_URL>/api/auth/callback/google`
3. Back up the database, then run `src/db/migrations/0003_auth_rbac_qr.sql`
4. Everyone signs in again. Save your real UPI ID before taking payments.

## Still open (not changed)
- Public admission POST accepts `paymentStatus: "Paid"` (the default) with no payment check.
- Public admission POST does not check that the chosen seat or bed is free.
- Seeded UPI ID `crystaldesk.sanctuary@icici` is used by fee QRs until you save your own.
- Rate limits are in memory (per server instance).
- `SECURITY.md` and `docs/` still describe the old JWT sessions.
