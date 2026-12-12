-- Inbound connections: a per-organization URL that other platforms POST to.
-- Entirely additive.

DO $$ BEGIN CREATE TYPE "inbound_receipt_status" AS ENUM ('SAMPLE', 'CREATED', 'DUPLICATE', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "inbound_endpoints" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organizations"("id"),
  "name" text NOT NULL,
  "token" text NOT NULL,
  "entity" "custom_field_entity" NOT NULL,
  "mapping" text,
  "active" boolean DEFAULT false NOT NULL,
  "last_received_at" timestamp,
  "received_count" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "inbound_endpoints_token_idx" ON "inbound_endpoints" ("token");
CREATE INDEX IF NOT EXISTS "inbound_endpoints_org_idx" ON "inbound_endpoints" ("organization_id");

CREATE TABLE IF NOT EXISTS "inbound_receipts" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organizations"("id"),
  "endpoint_id" text NOT NULL REFERENCES "inbound_endpoints"("id") ON DELETE CASCADE,
  "payload" text NOT NULL,
  "status" "inbound_receipt_status" NOT NULL,
  "record_id" text,
  "message" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "inbound_receipts_endpoint_idx" ON "inbound_receipts" ("endpoint_id", "created_at");
