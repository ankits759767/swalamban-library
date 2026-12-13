#!/usr/bin/env bash
# =============================================================================
# Security Purpose:
# Automated Backup Restore Verification Script (`scripts/restore-test.sh`).
# - Downloads latest GPG-encrypted dump from S3 (or local test path).
# - Decrypts with `BACKUP_GPG_PASSPHRASE`.
# - Spins up an ephemeral test database (`crystaldesk_restore_verify_tmp`),
#   restores with `pg_restore`, runs `ANALYZE`, and verifies row counts on
#   critical tables (`users`, `students`, `payments`, `seats`, `audit_log`).
# - Scheduled weekly via cron (`0 3 * * 0`) / GitHub Actions.
# =============================================================================

set -euo pipefail

: "${BACKUP_GPG_PASSPHRASE:?ERROR: BACKUP_GPG_PASSPHRASE is required}"
PG_ADMIN_URL="${PG_ADMIN_URL:-postgresql://postgres:postgres@127.0.0.1:5432/postgres}"
TEMP_DB="crystaldesk_restore_verify_$(date +%s)"
WORK_DIR="/tmp/crystaldesk_restore_test"
ENCRYPTED_FILE="${WORK_DIR}/latest.dump.gpg"
DECRYPTED_FILE="${WORK_DIR}/latest.dump"

mkdir -p "${WORK_DIR}"
chmod 700 "${WORK_DIR}"

notify_alert() {
  local status="$1"
  local msg="$2"
  echo "[${status}] ${msg}"
  if [[ -n "${BACKUP_MONITOR_WEBHOOK_URL:-}" ]]; then
    curl -fsS -X POST "${BACKUP_MONITOR_WEBHOOK_URL}" \
      -H "Content-Type: application/json" \
      -d "{\"service\":\"crystaldesk-restore-verify\",\"status\":\"${status}\",\"message\":\"${msg}\"}" \
      >/dev/null 2>&1 || true
  fi
}

cleanup() {
  rm -rf "${WORK_DIR}"
  psql "${PG_ADMIN_URL}" -c "DROP DATABASE IF EXISTS ${TEMP_DB};" >/dev/null 2>&1 || true
}
trap cleanup EXIT

if [[ -n "${LOCAL_BACKUP_FILE:-}" ]]; then
  cp "${LOCAL_BACKUP_FILE}" "${ENCRYPTED_FILE}"
else
  : "${BACKUP_S3_BUCKET:?ERROR: BACKUP_S3_BUCKET or LOCAL_BACKUP_FILE is required}"
  LATEST_KEY="$(aws s3api list-objects-v2 \
    --bucket "${BACKUP_S3_BUCKET}" \
    --prefix "daily/" \
    --query "sort_by(Contents, &LastModified)[-1].Key" \
    --output text)"
  aws s3 cp "s3://${BACKUP_S3_BUCKET}/${LATEST_KEY}" "${ENCRYPTED_FILE}"
fi

echo "[1/4] Decrypting backup archive..."
gpg --batch --yes \
  --passphrase-fd 3 \
  --decrypt \
  --output "${DECRYPTED_FILE}" \
  "${ENCRYPTED_FILE}" 3<<<"${BACKUP_GPG_PASSPHRASE}"

echo "[2/4] Provisioning temporary verification database (${TEMP_DB})..."
psql "${PG_ADMIN_URL}" -c "CREATE DATABASE ${TEMP_DB};"

TEMP_DB_URL="${PG_ADMIN_URL%/*}/${TEMP_DB}"

echo "[3/4] Running pg_restore into ${TEMP_DB}..."
pg_restore --no-owner --no-privileges --dbname="${TEMP_DB_URL}" "${DECRYPTED_FILE}"

echo "[4/4] Running ANALYZE and verifying critical table integrity..."
psql "${TEMP_DB_URL}" -c "ANALYZE;"

CRITICAL_TABLES=("users" "students" "payments" "seats" "audit_log")
for tbl in "${CRITICAL_TABLES[@]}"; do
  CNT="$(psql "${TEMP_DB_URL}" -t -A -c "SELECT COUNT(*) FROM ${tbl};")"
  echo "  -> Table ${tbl}: ${CNT} rows"
  if [[ -z "${CNT}" || "${CNT}" -lt 1 ]]; then
    notify_alert "RESTORE_VERIFY_FAILED" "Critical table ${tbl} has 0 rows after restore!"
    exit 1
  fi
done

notify_alert "RESTORE_VERIFY_HEALTHY" "Weekly restore test passed for ${TEMP_DB}"
exit 0
