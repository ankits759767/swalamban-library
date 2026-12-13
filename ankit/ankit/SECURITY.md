# Security overview

How sign-in and permissions work in this application.

## Sign-in
- Email and password (passwords stored only as bcrypt hashes, 12+ characters with upper, lower, digit and symbol required) or Google (only Google-verified email addresses).
- After sign-in the browser holds one session cookie that is `HttpOnly` and `SameSite=Strict` (and `Secure`, with a `__Host-` prefix, in production). It contains a random token; the session itself lives in the database and lasts 7 days.
- Repeated wrong passwords lock the account for a while. Sign-in and sign-up attempts are also rate limited.

## Permissions
- Roles: Super Admin, Co-Admin, Viewer, Student.
- Every protected request looks the user up in the database and uses the role stored there. Nothing about the role is trusted from the browser.
- New accounts are always Viewer. Only a Super Admin can change a role; the sign-up form cannot send a role.
- Payment settings can be changed only by a Super Admin. Co-Admins can read them.
- Students can see only their own records.

## Requests
- State-changing requests carry a CSRF token (double-submit cookie) and are validated with strict schemas.
- Prices and fee totals are always calculated on the server from the database.
- Public admission forms are always saved with the fee **Pending**; only staff can mark a fee Paid. Seats and beds are re-checked on the server so two applicants cannot take the same one.
- Security headers (CSP, HSTS, frame and content-type protection) are set in `next.config.ts`.
- Important actions (role changes, payment setting changes, admissions, payments) are written to the `audit_log` table.

## Things to know
- Rate limits are stored in memory of one server process; run a single instance, or add a shared limiter before scaling out. Rate limits use the visitor address, so a reverse proxy must overwrite `X-Forwarded-For`.
- The app creates and upgrades its own tables at start-up, so the database user in `DATABASE_URL` must own them. A restricted user works only after the tables already exist.
- Keep `.env` private and never commit it. See `docs/OPERATIONS.md` for backups and for rotating passwords and keys.
