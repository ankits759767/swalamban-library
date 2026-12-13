# CrystalDesk Sanctuary — 6-Step Security Incident Response Runbook (English + हिंदी)

> **Security Purpose:** Actionable, zero-ambiguity disaster recovery and breach containment playbook for the CrystalDesk SaaS Cloud.

---

## Step 1: DETECT (पता लगाना — घुसपैठ की पहचान कैसे करें)

### English
Monitor automated alerts from `src/lib/logger.ts` and the `audit_log` PostgreSQL table for these high-severity indicators of compromise (IoCs):
- **`SUPER_ADMIN_ALERT`**: Any unexpected promotion of a user account to `SUPER_ADMIN`.
- **`SETTINGS_MUTATION`**: Unauthorized changes to `settings.upi_id` (attacker swapping the library's UPI ID with their own VPA).
- **`AUTH_ACCOUNT_LOCKED` / Spike in `AUTH_LOGIN_FAILED`**: Credential stuffing or brute-force attack against `/api/auth`.
- **`RBAC_FORBIDDEN_403` / `CSRF_VALIDATION_FAILED`**: Repeated privilege-escalation probing from an authenticated session.

### हिंदी (Hindi)
`src/lib/logger.ts` और `audit_log` डेटाबेस टेबल में इन सुरक्षा चेतावनियों (Alerts) की तुरंत जाँच करें:
- **`SUPER_ADMIN_ALERT`**: बिना अनुमति किसी यूज़र का `SUPER_ADMIN` बनना।
- **`SETTINGS_MUTATION`**: `settings` टेबल में लाइब्रेरी की `upi_id` बदल जाना (यह सबसे गंभीर संकेत है कि हैकर पेमेंट अपने खाते में मोड़ने की कोशिश कर रहा है)।
- **`AUTH_ACCOUNT_LOCKED`**: लगातार गलत पासवर्ड ट्राई होना (Brute-force हमला)।

```sql
-- Check recent privileged mutations & UPI settings changes
SELECT id, actor_email, actor_role, action, entity_type, before_state, after_state, ip, created_at
FROM audit_log
ORDER BY created_at DESC
LIMIT 50;
```

---

## Step 2: CONTAIN (रोकथाम — हमले को तुरंत रोकना और सेशन समाप्त करना)

### English
1. **Rotate `JWT_SECRET` immediately** in your environment variables / secret manager and redeploy. This invalidates 100% of active `crystal_access_token` cookies across all browsers within seconds.
2. **Revoke all refresh tokens** in PostgreSQL so attackers cannot mint new access tokens:
```sql
UPDATE refresh_tokens SET revoked = TRUE;
UPDATE users SET locked_until = NOW() + INTERVAL '24 hours' WHERE role IN ('SUPER_ADMIN', 'STAFF');
```
3. **Isolate database network access**: Restrict PostgreSQL port `5432` to `127.0.0.1` or the private VPC security group only.

### हिंदी (Hindi)
1. **तुरंत `JWT_SECRET` बदलें**: एनवायरनमेंट वेरिएबल में नया `JWT_SECRET` डालें। इससे सभी पुराने लॉगिन सेशन तुरंत समाप्त हो जाएंगे।
2. **सभी Refresh Tokens को रद्द (Revoke) करें**: ऊपर दी गई SQL कमांड चलाकर `refresh_tokens` टेबल में `revoked = TRUE` सेट करें।
3. **डेटाबेस को आइसोलेट करें**: बाहरी नेटवर्क से पोर्ट `5432` का एक्सेस तुरंत ब्लॉक करें।

---

## Step 3: PRESERVE (साक्ष्य सुरक्षित रखना — क्लीनअप से पहले फॉरेंसिक बैकअप)

### English
**NEVER delete logs or wipe the server before preserving forensic evidence:**
1. Take an EBS / disk snapshot of the application host and database volume.
2. Export `audit_log`, `payment_logs`, and `refresh_tokens` to an immutable offline S3 bucket:
```bash
psql "$DATABASE_URL" -c "\copy (SELECT * FROM audit_log ORDER BY id) TO '/tmp/forensic_audit_log.csv' WITH CSV HEADER"
psql "$DATABASE_URL" -c "\copy (SELECT * FROM payment_logs ORDER BY id) TO '/tmp/forensic_payment_logs.csv' WITH CSV HEADER"
aws s3 cp /tmp/forensic_audit_log.csv "s3://${FORENSIC_BUCKET}/incident_$(date -u +%Y%m%dT%H%M%SZ)/" --object-lock-mode COMPLIANCE --object-lock-retain-until-date "$(date -u -d '+90 days' +%Y-%m-%dT%H:%M:%SZ)"
```

### हिंदी (Hindi)
**सर्वर साफ़ करने से पहले सभी फॉरेंसिक सबूत सुरक्षित करें:**
1. सर्वर डिस्क और डेटाबेस का तुरंत स्नैपशॉट लें।
2. `audit_log` और `payment_logs` को CSV में एक्सपोर्ट करके अलग S3 बकेट में अपलोड करें ताकि हैकर की IP और टाइमस्टैम्प सुरक्षित रहें।

---

## Step 4: ERADICATE (जड़ से हटाना — कमजोरी ढूँढना और बंद करना)

### English
1. Correlate the first unauthorized `audit_log` timestamp with HTTP access logs (`ip`, `user_agent`).
2. Audit `users` for rogue accounts or unauthorized role elevations:
```sql
SELECT id, name, email, role, last_login_ip, created_at FROM users WHERE role IN ('SUPER_ADMIN', 'STAFF');
```
3. Demote or lock any compromised accounts and verify `settings.upi_id` matches the library owner's verified bank VPA.

### हिंदी (Hindi)
1. `audit_log` में पहली संदिग्ध एंट्री का समय और IP एड्रेस देखें।
2. `users` टेबल की जाँच करें कि कोई अनजान `SUPER_ADMIN` या `STAFF` अकाउंट तो नहीं बना है।
3. `settings` टेबल में अपनी असली `upi_id` की पुष्टि करें।

---

## Step 5: RESTORE (पुनर्स्थापना — PITR रिकवरी और पासवर्ड रीसेट)

### English
Perform Point-In-Time Recovery (PITR) to the exact timestamp immediately preceding the breach (e.g., `2026-03-29 14:22:00 UTC`):

```bash
# 1. Stop PostgreSQL service
sudo systemctl stop postgresql

# 2. Move corrupted/breached data directory aside for forensics
sudo mv /var/lib/postgresql/16/main /var/lib/postgresql/16/main_breached_forensic

# 3. Restore latest physical base backup (pg_basebackup)
sudo mkdir -p /var/lib/postgresql/16/main
sudo tar -xzf /backups/basebackup/base.tar.gz -C /var/lib/postgresql/16/main
sudo chown -R postgres:postgres /var/lib/postgresql/16/main
sudo chmod 700 /var/lib/postgresql/16/main

# 4. Configure WAL replay target time before breach in postgresql.auto.conf
cat << 'EOF' | sudo tee -a /var/lib/postgresql/16/main/postgresql.auto.conf
restore_command = 'aws s3 cp s3://crystaldesk-wal-archive/%f %p'
recovery_target_time = '2026-03-29 14:22:00 UTC'
recovery_target_action = 'promote'
EOF

# 5. Create recovery.signal and start PostgreSQL to replay WAL segments up to target time
sudo -u postgres touch /var/lib/postgresql/16/main/recovery.signal
sudo systemctl start postgresql
```

If restoring from the GPG-encrypted logical custom dump (`scripts/backup.sh`):
```bash
gpg --decrypt --passphrase "$BACKUP_GPG_PASSPHRASE" crystaldesk_clean.dump.gpg > /tmp/clean.dump
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$DATABASE_URL" /tmp/clean.dump
```

### हिंदी (Hindi)
हमले के ठीक पहले के समय (Target Timestamp) पर डेटाबेस को रिकवर करने के लिए ऊपर दिए गए `pg_basebackup` + WAL PITR कमांड या `pg_restore` कमांड चलाएं, और सभी क्रेडेंशियल्स (`docs/CREDENTIAL_ROTATION.md` के अनुसार) बदल दें।

---

## Step 6: VERIFY & MONITOR (सत्यापन और 30-दिन की सघन निगरानी)

### English
1. Run `bash scripts/restore-test.sh` to verify table row counts and schema constraints.
2. Verify that `settings.upi_id` displays the owner's true VPA and test with the **₹1.00 Test QR** button in `/admin/settings/payment`.
3. Enable 30-day heightened monitoring on `audit_log` and rate-limit triggers.

### हिंदी (Hindi)
1. `bash scripts/restore-test.sh` चलाकर सभी टेबल्स की जाँच करें।
2. `/admin/settings/payment` पेज पर जाकर **₹1.00 Test QR** स्कैन करके पुष्टि करें कि पैसा सही बैंक खाते में जा रहा है।
3. अगले 30 दिनों तक `audit_log` की प्रतिदिन समीक्षा करें।
