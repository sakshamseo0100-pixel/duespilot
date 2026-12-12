-- Custom fields and saved views (Growth plan and above).
--
-- Entirely additive: no existing table is altered, so organizations without
-- the feature are unaffected and nothing here can change core behaviour.

DO $$ BEGIN
  CREATE TYPE "custom_field_entity" AS ENUM ('CUSTOMER', 'INVOICE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "custom_field_type" AS ENUM ('TEXT', 'NUMBER', 'DATE', 'SELECT', 'BOOLEAN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "custom_field_definitions" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organizations"("id"),
  "entity" "custom_field_entity" NOT NULL,
  "key" text NOT NULL,
  "label" text NOT NULL,
  "type" "custom_field_type" DEFAULT 'TEXT' NOT NULL,
  "options" text,
  "help_text" text,
  "required" boolean DEFAULT false NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "archived_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "custom_field_defs_org_entity_idx"
  ON "custom_field_definitions" ("organization_id", "entity");
CREATE UNIQUE INDEX IF NOT EXISTS "custom_field_defs_org_entity_key_idx"
  ON "custom_field_definitions" ("organization_id", "entity", "key");

CREATE TABLE IF NOT EXISTS "custom_field_values" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organizations"("id"),
  "field_id" text NOT NULL REFERENCES "custom_field_definitions"("id") ON DELETE CASCADE,
  "record_id" text NOT NULL,
  "value" text,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "custom_field_values_field_record_idx"
  ON "custom_field_values" ("field_id", "record_id");
CREATE INDEX IF NOT EXISTS "custom_field_values_org_record_idx"
  ON "custom_field_values" ("organization_id", "record_id");

CREATE TABLE IF NOT EXISTS "saved_views" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organizations"("id"),
  "user_id" text REFERENCES "users"("id") ON DELETE CASCADE,
  "entity" "custom_field_entity" NOT NULL,
  "name" text NOT NULL,
  "filters" text NOT NULL,
  "sort_key" text,
  "sort_dir" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "saved_views_org_entity_idx" ON "saved_views" ("organization_id", "entity");
