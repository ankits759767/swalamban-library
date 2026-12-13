# CrystalDesk Sanctuary — Production Security Architecture (`SECURITY.md`)

> **Security Purpose:** Architectural blueprint of the hardened Zero-Trust Next.js + PostgreSQL stack, detailing request validation, session cryptography, RBAC data scoping, and immutable backup recovery.

---

## 1. Zero-Trust Request Lifecycle Diagram

```text
+-----------------------------------------------------------------------------------+
|                               BROWSER CLIENT                                      |
|  - sessionUser initialized to `null` (Renders <LoginGate /> until verified)       |
|  - All requests via `apiFetch()` -> credentials: "include" + X-CSRF-Token header  |
|  - Zero client-side role switching; zero hardcoded credentials in prod bundle     |
+-----------------------------------------+-----------------------------------------+
                                          |
                                          | HTTPS (HSTS + CSP + X-Frame-Options: DENY)
                                          v
+-----------------------------------------------------------------------------------+
|                        NEXT.JS EDGE MIDDLEWARE (`src/middleware.ts`)              |
|  1. Sliding-Window Rate Limiter:                                                  |
|     - /api/auth/*   : 5 login attempts / 15 min / IP                              |
|     - /api/payment* : 30 requests / min / user                                    |
|     - /api/state    : 60 requests / min / user                                    |
|  2. Edge JWT Gate (`jose` HS256):                                                 |
|     - Blocks unauthenticated calls to `/api/*`, `/admin/*`, `/student/*`          |
+-----------------------------------------+-----------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
|                     API ROUTE HANDLERS (`src/app/api/**`)                         |
|  1. Double-Submit CSRF Check (`src/lib/auth/csrf.ts`):                            |
|     - Constant-time `crypto.timingSafeEqual(cookieToken, headerToken)`            |
|  2. Strict Zod Input Validation (`src/lib/validation/schemas.ts`):                |
|     - `.strict()` schemas reject unknown fields, SQLi/XSS payloads & bad amounts  |
|  3. Database-Backed RBAC (`src/lib/auth/rbac.ts` -> `requireRole()`):             |
|     - Queries `users` table in PostgreSQL on EVERY request (never trusts JWT role)|
|     - Checks `locked_until` brute-force lockout timestamp                         |
|  4. Role-Based Data Scoping (`/api/state`):                                       |
|     - STUDENT -> Own profile & own invoices only; other scholars' PII stripped    |
|     - STAFF   -> Operational access; Aadhaar/ID masked; no UPI settings mutation  |
|     - SUPER_ADMIN -> Full access + Step-up password re-auth for role changes      |
+-----------------------------------------+-----------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
|                        POSTGRESQL 16 DATABASE (`src/db/*`)                        |
|  - Transactional Mutations (`db.transaction`)                                     |
|  - Row-Level Security (RLS) policies on `students`, `payments`, `seats`           |
|  - Least-privilege runtime role (`crystal_app_user` — no DROP/TRUNCATE)           |
|  - Rotating Refresh Token hashes (`refresh_tokens`)                               |
|  - Immutable `audit_log` (actor, action, before_state, after_state, IP, UA)       |
+-----------------------------------------+-----------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
|                 IMMUTABLE OFFSITE BACKUP (`scripts/backup.sh`)                    |
|  - `pg_dump --format=custom` -> `gpg --symmetric AES256`                          |
|  - Cross-account AWS S3 upload with S3 Object Lock (COMPLIANCE mode, 30 days)     |
|  - Weekly automated restore verification (`scripts/restore-test.sh`)              |
+-----------------------------------------------------------------------------------+
```

---

## 2. Vulnerability Remediation Matrix (Before vs. After)

| # | Vulnerability Identified | Before (Vulnerable) | After (Hardened Production State) |
|---|---|---|---|
| 1 | Default Session = `SUPER_ADMIN` | `useState<SessionUser>({ role: "SUPER_ADMIN" })` | `useState<SessionUser \| null>(null)` + `<LoginGate />` blocks workspace until `GET /api/auth/me` succeeds |
| 2 | Client-Side Role Switching | `handleRoleQuickSwitch()` mutated React state directly | Removed completely; role is hydrated strictly from PostgreSQL via `/api/auth/me` |
| 3 | Signup Privilege Escalation | `<select>` allowed choosing `SUPER_ADMIN` on signup | Signup UI has no role selector; `/api/auth` ignores client `role` and forces `"STUDENT"` |
| 4 | Hardcoded Demo Passwords | Plaintext `Admin@123` buttons in bundle | Stripped from UI and bundle; gated behind `process.env.NEXT_PUBLIC_DEMO_MODE === "true"` |
| 5 | Unauthenticated `fetch()` | Raw `fetch("/api/state")` without credentials/CSRF | All calls use `apiFetch()` (`src/lib/apiClient.ts`) with `credentials: "include"` + `x-csrf-token` |
| 6 | No Auth Rate Limiting | Unlimited login/signup attempts | Sliding-window rate limit (5/15m login, 3/hr signup) + 15-min DB account lockout (`locked_until`) |
| 7 | Unvalidated JSON Inputs | Raw `req.json()` passed to queries | Centralized `.strict()` Zod schemas in `src/lib/validation/schemas.ts` |
| 8 | Full DB Dump in `/api/state` | Returned all students & payments to everyone | Role-scoped in `GET /api/state`: `STUDENT` receives only their own record & invoices; PII masked |
| 9 | Missing Security Headers | Default Next.js config | CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` in `next.config.ts` |
| 10 | Missing CSRF & Cookie Flags | Local token payload without `httpOnly` | `httpOnly`, `Secure`, `SameSite=Strict` cookies + Double-Submit CSRF (`src/lib/auth/csrf.ts`) |
| 11 | Stack Trace / Console Leakage | `console.error(err)` in routes & client | Structured JSON logger (`src/lib/logger.ts`) with recursive PII/secret redaction |
| 12 | No Admin Audit Trail | Unlogged state mutations | Immutable `audit_log` table capturing `actorId`, `beforeState`, `afterState`, `ip`, `userAgent` |
