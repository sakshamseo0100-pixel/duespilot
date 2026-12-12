-- Customer self-service portal token, promise-to-pay alert flag, monthly
-- ledger auto-share settings. Defaults preserve existing behaviour.
ALTER TABLE customers ADD COLUMN IF NOT EXISTS portal_token text;
CREATE UNIQUE INDEX IF NOT EXISTS customers_portal_token_idx ON customers (portal_token);
ALTER TABLE follow_ups ADD COLUMN IF NOT EXISTS promise_alert_sent_at timestamp;
ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS ledger_autoshare_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ledger_autoshare_day integer NOT NULL DEFAULT 2;
ALTER TYPE reminder_type ADD VALUE IF NOT EXISTS 'LEDGER';
ALTER TABLE reminder_logs ALTER COLUMN invoice_id DROP NOT NULL;
