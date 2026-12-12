-- WhatsApp reminders (see src/lib/whatsapp.ts).
--
-- Both org flags default to a state that changes nothing for existing
-- organizations: WhatsApp off, and fallback-to-email on for whenever it is
-- switched on. Nobody's reminders change behaviour until they opt in.
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "reminders_whatsapp_enabled" boolean DEFAULT false NOT NULL;
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "whatsapp_fallback_to_email" boolean DEFAULT true NOT NULL;

-- Per-send WhatsApp detail on the reminder log. All nullable: every existing
-- row is an email send and should stay exactly as it is.
ALTER TABLE "reminder_logs" ADD COLUMN IF NOT EXISTS "recipient_phone" text;
ALTER TABLE "reminder_logs" ADD COLUMN IF NOT EXISTS "provider_message_id" text;
ALTER TABLE "reminder_logs" ADD COLUMN IF NOT EXISTS "delivery_status" text;
ALTER TABLE "reminder_logs" ADD COLUMN IF NOT EXISTS "delivery_updated_at" timestamp;

-- Delivery receipts arrive keyed only by Meta's message id, so this lookup
-- happens on every webhook call.
CREATE INDEX IF NOT EXISTS "reminder_logs_provider_message_idx" ON "reminder_logs" ("provider_message_id");
