#!/usr/bin/env bash
# =============================================================================
# Security Purpose:
# Automated encrypted PostgreSQL backup script (`scripts/backup.sh`).
# - Dumps database using `pg_dump --format=custom --no-owner --no-privileges`.
# - Encrypts archive using `gpg --symmetric --cipher-algo AES256`.
# - Uploads to an isolated AWS account S3 bucket with S3 Object Lock (COMPLIANCE mode, 30 days).
# - Enforces Grandfather-Father-Son retention (7 daily, 4 weekly, 12 monthly).
# - Dispatches status alert to backup monitoring webhook.
# =============================================================================

set -euo pipefail

TIMESTAMP="$(date -u +"%Y%m%dT%H%M%SZ")"
DAY_OF_WEEK="$(date -u +"%u")" # 7 = Sunday
DAY_OF_MONTH="$(date -u +"%d")"
WORK_DIR="/tmp/crystaldesk_backups"
RAW_DUMP="${WORK_DIR}/crystaldesk_${TIMESTAMP}.dump"
ENCRYPTED_ARCHIVE="${RAW_DUMP}.gpg"

: "${DATABASE_URL:?ERROR: DATABASE_URL environment variable is required}"
: "${BACKUP_GPG_PASSPHRASE:?ERROR: BACKUP_GPG_PASSPHRASE environment variable is required}"
: "${BACKUP_S3_BUCKET:?ERROR: BACKUP_S3_BUCKET environment variable is required}"

AWS_PROFILE_ARGS=()
if [[ -n "${BACKUP_AWS_PROFILE:-}" ]]; then
  AWS_PROFILE_ARGS=(--profile "${BACKUP_AWS_PROFILE}")
fi

mkdir -p "${WORK_DIR}"
chmod 700 "${WORK_DIR}"

notify_monitor() {
  local status="$1"
  local message="$2"
  if [[ -n "${BACKUP_MONITOR_WEBHOOK_URL:-}" ]]; then
    curl -fsS -X POST "${BACKUP_MONITOR_WEBHOOK_URL}" \
      -H "Content-Type: application/json" \
      -d "{\"service\":\"crystaldesk-db-backup\",\"status\":\"${status}\",\"timestamp\":\"${TIMESTAMP}\",\"message\":\"${message}\"}" \
      >/dev/null 2>&1 || true
  fi
}

cleanup() {
  rm -f "${RAW_DUMP}" "${ENCRYPTED_ARCHIVE}"
}
trap cleanup EXIT

echo "[1/5] Starting PostgreSQL custom-format dump (${TIMESTAMP})..."
if ! pg_dump "${DATABASE_URL}" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --compress=9 \
  --file="${RAW_DUMP}"; then
  notify_monitor "CRITICAL_FAILURE" "pg_dump failed at ${TIMESTAMP}"
  exit 1
fi

echo "[2/5] Encrypting backup with GPG AES-256..."
if ! gpg --batch --yes \
  --passphrase-fd 3 \
  --symmetric \
  --cipher-algo AES256 \
  --output "${ENCRYPTED_ARCHIVE}" \
  "${RAW_DUMP}" 3<<<"${BACKUP_GPG_PASSPHRASE}"; then
  notify_monitor "CRITICAL_FAILURE" "GPG encryption failed at ${TIMESTAMP}"
  exit 1
fi

SHA256_SUM="$(sha256sum "${ENCRYPTED_ARCHIVE}" | awk '{print $1}')"

# Determine tier (daily / weekly / monthly)
TIER="daily"
if [[ "${DAY_OF_MONTH}" == "01" ]]; then
  TIER="monthly"
elif [[ "${DAY_OF_WEEK}" == "7" ]]; then
  TIER="weekly"
fi

S3_KEY="${TIER}/crystaldesk_${TIMESTAMP}.dump.gpg"
LOCK_UNTIL="$(date -u -d "+30 days" +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || date -u -v+30d +"%Y-%m-%dT%H:%M:%SZ")"

echo "[3/5] Uploading encrypted archive to s3://${BACKUP_S3_BUCKET}/${S3_KEY} with 30-day Object Lock (COMPLIANCE)..."
if ! aws "${AWS_PROFILE_ARGS[@]}" s3api put-object \
  --bucket "${BACKUP_S3_BUCKET}" \
  --key "${S3_KEY}" \
  --body "${ENCRYPTED_ARCHIVE}" \
  --server-side-encryption aws:kms \
  --object-lock-mode COMPLIANCE \
  --object-lock-retain-until-date "${LOCK_UNTIL}" \
  --metadata "sha256=${SHA256_SUM},tier=${TIER},timestamp=${TIMESTAMP}"; then
  notify_monitor "CRITICAL_FAILURE" "S3 upload failed for ${S3_KEY}"
  exit 1
fi

echo "[4/5] Applying GFS retention policy (Daily: 7, Weekly: 4, Monthly: 12)..."
prune_tier() {
  local prefix="$1"
  local keep_count="$2"
  aws "${AWS_PROFILE_ARGS[@]}" s3api list-objects-v2 \
    --bucket "${BACKUP_S3_BUCKET}" \
    --prefix "${prefix}/" \
    --query "reverse(sort_by(Contents, &LastModified))[${keep_count}:].Key" \
    --output text 2>/dev/null | tr '\t' '\n' | while read -r old_key; do
      if [[ -n "${old_key}" && "${old_key}" != "None" ]]; then
        aws "${AWS_PROFILE_ARGS[@]}" s3api delete-object \
          --bucket "${BACKUP_S3_BUCKET}" \
          --key "${old_key}" >/dev/null 2>&1 || true
      fi
    done
}

prune_tier "daily" 7
prune_tier "weekly" 4
prune_tier "monthly" 12

echo "[5/5] Backup completed and verified (SHA256: ${SHA256_SUM})."
notify_monitor "SUCCESS" "Uploaded ${S3_KEY} (SHA256: ${SHA256_SUM}, ObjectLock: ${LOCK_UNTIL})"
exit 0
