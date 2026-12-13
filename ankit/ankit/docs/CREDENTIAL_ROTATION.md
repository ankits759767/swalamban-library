# CrystalDesk Sanctuary — Post-Breach Credential Rotation Checklist

> **Security Purpose:** Strict sequential rotation order to terminate active attacker sessions first, lock database access second, and re-key external integrations third.

---

## ⚠️ CRITICAL RULE: ORDER MATTERS
Never rotate application user passwords *before* rotating `JWT_SECRET` and database credentials—otherwise an attacker holding a valid JWT or active database connection can immediately intercept or overwrite the new credentials.

---

### Priority 1: `JWT_SECRET` & Session Revocation (T + 0 minutes)
- [ ] Generate a new 64-byte cryptographic secret:
  ```bash
  openssl rand -hex 64
  ```
- [ ] Update `JWT_SECRET` in the production environment / secret manager and trigger an immediate zero-downtime redeploy.
- [ ] Revoke all persisted refresh tokens in PostgreSQL:
  ```sql
  UPDATE refresh_tokens SET revoked = TRUE;
  ```
- **Effect:** Kills 100% of active `crystal_access_token` and `crystal_refresh_token` cookies immediately.

---

### Priority 2: PostgreSQL Database Credentials (T + 5 minutes)
- [ ] Rotate password for the least-privilege application role (`crystal_app_user`) and superuser (`postgres`):
  ```sql
  ALTER ROLE crystal_app_user WITH PASSWORD '<NEW_32_BYTE_RANDOM_PASSWORD>';
  ALTER ROLE postgres WITH PASSWORD '<NEW_32_BYTE_ADMIN_PASSWORD>';
  ```
- [ ] Terminate all existing PostgreSQL backend connections except your current recovery session:
  ```sql
  SELECT pg_terminate_backend(pid)
  FROM pg_stat_activity
  WHERE datname = current_database() AND pid <> pg_backend_pid();
  ```
- [ ] Update `DATABASE_URL` in the application runtime environment.

---

### Priority 3: Payment Gateway & Merchant UPI Verification (T + 10 minutes)
- [ ] Inspect `settings` table to verify `upi_id` and `display_name` have not been tampered with:
  ```sql
  SELECT key, value, updated_at FROM settings WHERE key IN ('upi_id', 'display_name', 'razorpay_key_id');
  ```
- [ ] If Razorpay / PhonePe API keys (`razorpay_key_id`, `razorpay_key_secret`) are configured, revoke them in the merchant dashboard and issue new live keys.

---

### Priority 4: AWS S3 Backup Credentials & GPG Passphrase (T + 15 minutes)
- [ ] Rotate the IAM Access Key / Role credentials used by `scripts/backup.sh` (`BACKUP_AWS_PROFILE`).
- [ ] Verify S3 Object Lock (`COMPLIANCE` mode) is intact on the backup bucket so historical backups could not have been deleted.
- [ ] Generate a new `BACKUP_GPG_PASSPHRASE` (`openssl rand -base64 48`) for future backups (archive the old passphrase in offline hardware vault for decrypting historical backups).

---

### Priority 5: All `SUPER_ADMIN` & `STAFF` User Passwords (T + 20 minutes)
- [ ] Force password reset for all `SUPER_ADMIN` and `STAFF` users in `users` table (bcrypt cost 12, min 12 chars + upper/lower/digit/symbol).
- [ ] Clear any temporary account lockouts once verified:
  ```sql
  UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE role = 'SUPER_ADMIN';
  ```

---

### Priority 6: Upstash Redis, SMTP, WhatsApp & Monitoring Webhooks (T + 30 minutes)
- [ ] Rotate `UPSTASH_REDIS_REST_TOKEN` (if external Redis rate-limiting is enabled).
- [ ] Rotate SMTP / transactional email API keys.
- [ ] Rotate `BACKUP_MONITOR_WEBHOOK_URL` and SIEM ingestion tokens.
