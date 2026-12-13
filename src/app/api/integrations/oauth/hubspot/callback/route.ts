import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { oauthConnections } from "@/db/schema";
import { verifyOAuthState } from "@/lib/oauth-state";
import { exchangeCodeForTokens, fetchAccountLabel } from "@/lib/hubspot-oauth";
import { encryptSecret } from "@/lib/crypto";
import { audit } from "@/lib/api-helpers";

function redirectWithError(origin: string, error: string) {
  return NextResponse.redirect(new URL(`/dashboard/integrations?oauthError=${encodeURIComponent(error)}`, origin));
}

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const stateParam = req.nextUrl.searchParams.get("state");
  const hubspotError = req.nextUrl.searchParams.get("error");

  if (hubspotError) {
    // The owner clicked "Don't allow" on HubSpot's own consent screen — not
    // a failure on our side, so no need to log it as one.
    return redirectWithError(origin, "hubspot-declined");
  }
  if (!code || !stateParam) return redirectWithError(origin, "hubspot-missing-params");

  const state = verifyOAuthState(stateParam);
  if (!state || state.provider !== "HUBSPOT") return redirectWithError(origin, "hubspot-invalid-state");

  try {
    const tokens = await exchangeCodeForTokens(code, origin);
    const accountLabel = await fetchAccountLabel(tokens.accessToken);

    await db
      .insert(oauthConnections)
      .values({
        organizationId: state.organizationId,
        provider: "HUBSPOT",
        accessToken: encryptSecret(tokens.accessToken),
        refreshToken: encryptSecret(tokens.refreshToken),
        expiresAt: tokens.expiresAt,
        accountLabel,
        connectedByUserId: state.userId,
      })
      .onConflictDoUpdate({
        target: [oauthConnections.organizationId, oauthConnections.provider],
        set: {
          accessToken: encryptSecret(tokens.accessToken),
          refreshToken: encryptSecret(tokens.refreshToken),
          expiresAt: tokens.expiresAt,
          accountLabel,
          connectedByUserId: state.userId,
          lastSyncError: null,
          updatedAt: new Date(),
        },
      });

    await audit({
      organizationId: state.organizationId,
      userId: state.userId,
      action: "CRM_CONNECTED",
      entityType: "oauth_connection",
      entityId: "hubspot",
      detail: accountLabel ? `HubSpot (${accountLabel})` : "HubSpot",
    });

    return NextResponse.redirect(new URL("/dashboard/integrations?connected=hubspot", origin));
  } catch (err) {
    console.error("[hubspot-oauth-callback]", err);
    return redirectWithError(origin, "hubspot-connect-failed");
  }
}
