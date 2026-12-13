-- Migration: 0003_auth_rbac_qr.sql
-- Google sign-in, database sessions, CO_ADMIN/VIEWER roles, payment QR settings.
-- `audit_log` already exists (0002) and already stores actor, target, old/new state, time and IP.
BEGIN;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
UPDATE users SET role = 'CO_ADMIN' WHERE role = 'STAFF';
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('SUPER_ADMIN', 'CO_ADMIN', 'VIEWER', 'STUDENT'));
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'VIEWER';
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS image TEXT;

CREATE TABLE IF NOT EXISTS accounts (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_account_id TEXT NOT NULL,
  PRIMARY KEY (provider, provider_account_id)
);

-- 0002 created an unused sessions table with a different shape. Keep it, renamed.
DO $$
BEGIN
  IF to_regclass('sessions') IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'sessions' AND column_name = 'session_token'
  ) THEN
    ALTER TABLE sessions RENAME TO sessions_legacy;
    ALTER INDEX IF EXISTS sessions_pkey RENAME TO sessions_legacy_pkey;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS sessions (
  session_token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

CREATE TABLE IF NOT EXISTS payment_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  upi_id TEXT NOT NULL,
  phonepe_number TEXT NOT NULL DEFAULT '',
  paytm_number TEXT NOT NULL DEFAULT '',
  qr_image TEXT NOT NULL DEFAULT '',
  updated_by INTEGER,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- The app logs sessions out by deleting rows.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'academy_app_user') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON sessions TO academy_app_user;
    GRANT SELECT, INSERT, UPDATE ON accounts, payment_settings TO academy_app_user;
  END IF;
END $$;

DROP TABLE IF EXISTS refresh_tokens;
COMMIT;
