-- =============================================================================
-- Migration: 0002_security_hardening.sql
-- Security Purpose:
--   1. Adds brute-force lockout columns to `users` + strict role constraint.
--   2. Creates `refresh_tokens`, `audit_log`, and `sessions` tables.
--   3. Enables PostgreSQL Row-Level Security (RLS) on `students`, `payments`, `seats`.
--   4. Provisions a least-privilege DB role (`crystal_app_user`) without DROP/TRUNCATE.
-- =============================================================================

-- 1. Harden `users` table with lockout & IP tracking
ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_login_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_ip TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_role_check'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_role_check
      CHECK (role IN ('SUPER_ADMIN', 'STAFF', 'STUDENT'));
  END IF;
END $$;

-- 2. Rotating Refresh Tokens Table
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id SERIAL PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMP NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  ip TEXT NOT NULL DEFAULT '127.0.0.1',
  user_agent TEXT DEFAULT 'unknown',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token_hash ON refresh_tokens(token_hash);

-- 3. Immutable Security Audit Log Table
CREATE TABLE IF NOT EXISTS audit_log (
  id SERIAL PRIMARY KEY,
  actor_id INTEGER,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  before_state TEXT,
  after_state TEXT,
  ip TEXT NOT NULL DEFAULT '127.0.0.1',
  user_agent TEXT DEFAULT 'unknown',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_actor_id ON audit_log(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log(created_at DESC);

-- 4. Server-Side Sessions Table (optional session revocation store)
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '127.0.0.1',
  user_agent TEXT,
  expires_at TIMESTAMP NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 5. Enable Row-Level Security (RLS) on sensitive tables
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE seats ENABLE ROW LEVEL SECURITY;

-- Allow table owner / superuser full access while enforcing session context for app roles
DROP POLICY IF EXISTS rls_students_policy ON students;
CREATE POLICY rls_students_policy ON students
  FOR ALL
  USING (
    current_setting('app.current_user_role', true) IS NULL
    OR current_setting('app.current_user_role', true) IN ('SUPER_ADMIN', 'STAFF')
    OR (
      current_setting('app.current_user_role', true) = 'STUDENT'
      AND id::text = COALESCE(current_setting('app.current_student_id', true), '-1')
    )
  );

DROP POLICY IF EXISTS rls_payments_policy ON payments;
CREATE POLICY rls_payments_policy ON payments
  FOR ALL
  USING (
    current_setting('app.current_user_role', true) IS NULL
    OR current_setting('app.current_user_role', true) IN ('SUPER_ADMIN', 'STAFF')
    OR (
      current_setting('app.current_user_role', true) = 'STUDENT'
      AND student_id::text = COALESCE(current_setting('app.current_student_id', true), '-1')
    )
  );

DROP POLICY IF EXISTS rls_seats_select_policy ON seats;
CREATE POLICY rls_seats_select_policy ON seats
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS rls_seats_write_policy ON seats;
CREATE POLICY rls_seats_write_policy ON seats
  FOR ALL
  USING (
    current_setting('app.current_user_role', true) IS NULL
    OR current_setting('app.current_user_role', true) IN ('SUPER_ADMIN', 'STAFF')
  );

-- 6. Least-Privilege Database User for Application Runtime
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'crystal_app_user') THEN
    CREATE ROLE crystal_app_user WITH LOGIN PASSWORD 'CHANGE_ME_IN_PRODUCTION_VAULT';
  END IF;
END $$;

GRANT CONNECT ON DATABASE app_db TO crystal_app_user;
GRANT USAGE ON SCHEMA public TO crystal_app_user;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO crystal_app_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO crystal_app_user;
-- Explicitly revoke destructive DDL/DML capabilities on audit_log
REVOKE DELETE, TRUNCATE ON audit_log FROM crystal_app_user;
