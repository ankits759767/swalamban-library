-- Migration: 0001_payment_receive_qr.sql
-- Adds Payment Receive QR module tables (`settings`, `payment_logs`) and extends `payments`

ALTER TABLE payments ADD COLUMN IF NOT EXISTS invoice_no TEXT NOT NULL DEFAULT 'INV-2025-0001';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'Library Fee';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS period TEXT NOT NULL DEFAULT 'Mar 2025';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS utr TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS qr_payload TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS marked_by TEXT DEFAULT 'System Admin';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_logs (
  id SERIAL PRIMARY KEY,
  payment_id INTEGER,
  action TEXT NOT NULL,
  by_user TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '127.0.0.1',
  details TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
