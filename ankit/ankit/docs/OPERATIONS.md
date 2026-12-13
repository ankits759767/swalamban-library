# Operations guide

## Backup and restore (PostgreSQL)

```bash
# backup (run daily; store the file somewhere other than the server)
pg_dump "$DATABASE_URL" --format=custom --file=academy_$(date +%F).dump

# restore into an empty database
pg_restore --clean --if-exists --dbname="$DATABASE_URL" academy_2026-01-01.dump
```

On Windows use the full path of `pg_dump.exe` from your PostgreSQL `bin` folder. Test a restore at least once.
`scripts/backup.sh` and `scripts/restore-test.sh` are optional examples for encrypted off-site backups (they need GPG and AWS S3 settings from `.env.example`).

## Change a password or key

- **Admin password forgotten:** run `npm run setup` (it also signs the admin out everywhere).
- **Database password:** `ALTER USER postgres WITH PASSWORD '<new>';` then update `DATABASE_URL` in `.env` and restart.
- **Sign everyone out** (for example after a phone is lost): run `DELETE FROM sessions;` in the database.
- **Google keys:** create a new client secret in Google Cloud, update `.env`, restart, then delete the old secret.
- **NEXTAUTH_SECRET:** generate a new value with `openssl rand -base64 32`, update `.env`, restart.

## If you suspect an account was misused

1. Sign everyone out (`DELETE FROM sessions;`).
2. In **Users**, set the person's role back to Viewer; reset passwords by running `npm run setup` (admin) or asking the user to sign up again after you remove the account.
3. Check the activity history and `audit_log` table for what changed and from which address.
4. Change the database password and the Google secret as above.

## Updating the software

Back up the database first. Extract the new files over the old folder (keep `.env`), run `npm install`, then restart.
Tables are upgraded automatically at start-up.
