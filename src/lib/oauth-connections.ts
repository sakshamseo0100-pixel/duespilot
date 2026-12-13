// Shared reads/writes against oauth_connections, used by both providers'
// callback routes and by the generic sync/disconnect routes under
// /api/integrations/oauth/[provider]. Kept out of any single route.ts file
// because Next.js only allows HTTP-method exports (and a short list of
// config exports) from a route file — anything else fails the build.

import { db } from "@/db";
import { oauthConnections } from "@/db/schema";
import { and, eq } from "drizzle-orm";

export type OAuthProvider = "HUBSPOT" | "ZOHO";

export function parseProvider(raw: string): OAuthProvider | null {
  const upper = raw.toUpperCase();
  return upper === "HUBSPOT" || upper === "ZOHO" ? upper : null;
}

export async function getConnection(organizationId: string, provider: OAuthProvider) {
  const [row] = await db
    .select()
    .from(oauthConnections)
    .where(and(eq(oauthConnections.organizationId, organizationId), eq(oauthConnections.provider, provider)))
    .limit(1);
  return row ?? null;
}

export async function listConnections(organizationId: string) {
  return db.select().from(oauthConnections).where(eq(oauthConnections.organizationId, organizationId));
}

export async function deleteConnection(organizationId: string, provider: OAuthProvider) {
  await db
    .delete(oauthConnections)
    .where(and(eq(oauthConnections.organizationId, organizationId), eq(oauthConnections.provider, provider)));
}
