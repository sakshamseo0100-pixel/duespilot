-- Reminder rules + owner digest toggles on organizations.
-- All defaults preserve existing behaviour (rules off, digests off).
ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS reminder_skip_part_paid boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reminder_skip_if_paid_within_days integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reminder_bad_debt_after_days integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS digest_daily_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS digest_weekly_enabled boolean NOT NULL DEFAULT false;
