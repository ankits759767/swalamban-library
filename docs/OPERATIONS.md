# Operations — Swalamban Library

## Deploy
1. Set all env vars from `.env.example` on your host.
2. `npm install --omit=dev`
3. `npx drizzle-kit push`
4. `npm run build`
5. `npm start`

## Backup
Run `scripts/backup.sh` daily (encrypted pg_dump to S3).
Test restore with `scripts/restore-test.sh`.

## Cron
Reservation cleanup: `CRON_SECRET` protected cron hits `/api/reservations` cleanup.

## Monitoring
Health check: `/api/health`
Audit log: all mutations written to `audit_log` table.