import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { oauthConnections } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { parseProvider, getConnection } from "@/lib/oauth-connections";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import { syncContactsAsCustomers, type NormalizedContact } from "@/lib/crm-sync";
import * as hubspot from "@/lib/hubspot-oauth";
import * as zoho from "@/lib/zoho-oauth";
import { requireFeature } from "@/lib/subscription";

// Pulls contacts from the connected CRM and creates any that are new here.
// Safe to call repeatedly — src/lib/crm-sync.ts skips anything already
// matched by external id or business name, same rule the webhook-based
// inbound route uses.
export async function POST(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    await requireFeature(user.organizationId, "CRM_INTEGRATIONS");

    const { provider: rawProvider } = await ctx.params;
    const provider = parseProvider(rawProvider);
    if (!provider) throw new ValidationError("Unknown provider.");

    const connection = await getConnection(user.organizationId, provider);
    if (!connection) throw new ValidationError(`${provider === "HUBSPOT" ? "HubSpot" : "Zoho CRM"} is not connected.`);

    let accessToken = decryptSecret(connection.accessToken);
    const needsRefresh = connection.expiresAt.getTime() < Date.now() + 60_000; // refresh a minute early

    try {
      let contacts: NormalizedContact[];

      if (provider === "HUBSPOT") {
        if (needsRefresh) {
          const refreshed = await hubspot.refreshTokens(decryptSecret(connection.refreshToken));
          accessToken = refreshed.accessToken;
          await db
            .update(oauthConnections)
            .set({ accessToken: encryptSecret(refreshed.accessToken), expiresAt: refreshed.expiresAt, updatedAt: new Date() })
            .where(eq(oauthConnections.id, connection.id));
        }
        const raw = await hubspot.fetchContacts(accessToken);
        contacts = raw.map((c) => ({
          externalId: c.id,
          businessName: c.properties.company ?? "",
          contactPerson: [c.properties.firstname, c.properties.lastname].filter(Boolean).join(" "),
          phone: c.properties.phone ?? undefined,
          email: c.properties.email ?? undefined,
          city: c.properties.city ?? undefined,
        }));
      } else {
        const apiDomain = connection.apiDomain ?? "https://www.zohoapis.in";
        if (needsRefresh) {
          const refreshed = await zoho.refreshTokens(decryptSecret(connection.refreshToken));
          accessToken = refreshed.accessToken;
          await db
            .update(oauthConnections)
            .set({ accessToken: encryptSecret(refreshed.accessToken), expiresAt: refreshed.expiresAt, updatedAt: new Date() })
            .where(eq(oauthConnections.id, connection.id));
        }
        const raw = await zoho.fetchContacts(accessToken, apiDomain);
        contacts = raw.map((c) => ({
          externalId: String(c.id),
          businessName: String(c.Account_Name ?? ""),
          contactPerson: [c.First_Name, c.Last_Name].filter(Boolean).join(" "),
          phone: c.Phone ? String(c.Phone) : undefined,
          email: c.Email ? String(c.Email) : undefined,
          city: c.Mailing_City ? String(c.Mailing_City) : undefined,
        }));
      }

      const outcome = await syncContactsAsCustomers(
        user.organizationId,
        contacts,
        provider === "HUBSPOT" ? "hubspot" : "zoho"
      );

      await db
        .update(oauthConnections)
        .set({ lastSyncedAt: new Date(), lastSyncError: null, updatedAt: new Date() })
        .where(eq(oauthConnections.id, connection.id));

      return NextResponse.json({ ok: true, fetched: contacts.length, ...outcome });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sync failed.";
      await db
        .update(oauthConnections)
        .set({ lastSyncError: message.slice(0, 500), updatedAt: new Date() })
        .where(eq(oauthConnections.id, connection.id));
      throw err;
    }
  } catch (err) {
    return errorResponse(err);
  }
}
