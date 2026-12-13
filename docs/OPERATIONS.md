# Operations and handover

## Production setup

1. Set DATABASE_URL to the managed PostgreSQL database.
2. Set NEXTAUTH_URL to the HTTPS domain and NEXTAUTH_SECRET to a long random value.
3. Set INITIAL_SUPER_ADMIN_EMAIL/PASSWORD for first bootstrap; remove the password from env after setup if your deployment policy requires it.
4. Configure SMTP credentials for verification/reset email. Configure Google OAuth only if used.
5. Enter real UPI ID, display name, address and phone in Payment Settings.
6. Run `npm ci && npm run build`, then deploy the production server.

## Backups

Run daily: `pg_dump "$DATABASE_URL" --format=custom --file=academy_$(date +%F).dump`.

Restore to an empty database: `pg_restore --clean --if-exists --dbname="$DATABASE_URL" academy_YYYY-MM-DD.dump`.

Test restore at least once before handover. Store encrypted copies off-server and document retention. `scripts/backup.sh` and `scripts/restore-test.sh` are optional examples requiring GPG/AWS configuration.

## Reservation cleanup

The public catalog and authenticated state expire 30-minute Pending holds. Optional cron: every 5 minutes call `GET /api/reservations` with `Authorization: Bearer $CRON_SECRET`.

## Payment operations

UPI is manual verification: staff check the actual transfer, enter 12-digit UTR and mark Paid. Refunds record an external bank transfer; they do not transfer funds from the app. Never enter a fabricated UTR.

## Account recovery

Users can request verification/reset at `/account`. SMTP must be configured for real email delivery. SUPER_ADMIN can verify identity after checking an ID document, then assign STUDENT only when exactly one admission email matches.

## Monitoring

Monitor `/api/health`, server logs, database backups, failed logins, payment conflicts and reservation cleanup. Rate limits are process-local; use a single instance or shared gateway limiter before scaling out.

## Updates

Back up first. Deploy the new ZIP, preserve `.env`, run `npm ci`, typegen/TypeScript/lint/build/tests, then restart. Review any unique-index conflict for legacy duplicate UTRs before applying production data changes.
