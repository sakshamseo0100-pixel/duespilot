import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

declare global {
  var __duespilot_pg__: ReturnType<typeof postgres> | undefined;
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not set. See docs/DEPLOYMENT.md for how to configure a database."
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
