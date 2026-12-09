import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

declare global {
  var __duespilot_pg__: ReturnType<typeof postgres> | undefined;
}

// APP_DATABASE_URL takes priority over DATABASE_URL: this project also has a
// Vercel-managed Neon marketplace integration connected, which auto-syncs its
// own DATABASE_URL value into the project's env vars on every deploy
// (overwriting any manual value). To avoid that clash, the app's own
// connection string is stored under APP_DATABASE_URL instead, and DATABASE_URL
// is kept only as a local-dev fallback.
const connectionString = process.env.APP_DATABASE_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    "APP_DATABASE_URL (or DATABASE_URL for local dev) is not set. See docs/DEPLOYMENT.md for how to configure a database."
  );
}

// Reuse the connection across hot-reloads in dev / across invocations in the
// same serverless instance, instead of opening a new pool every import.
const client =
  global.__duespilot_pg__ ??
  postgres(connectionString, { max: 5, prepare: false });
if (process.env.NODE_ENV !== "production") {
  global.__duespilot_pg__ = client;
}

export const db = drizzle(client, { schema });
