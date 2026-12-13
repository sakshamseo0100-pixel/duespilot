import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { oauthConnections } from "@/db/schema";
import { verifyOAuthState } from "@/lib/oauth-state";
import { exchangeCodeForTokens } from "@/lib/zoho-oauth";
import { encryptSecret } from "@/lib/crypto";
import { audit } from "@/lib/api-helpers";

function redirectWithError(origin: string, error: string) {
  return NextResponse.redirect(new URL(`/dashboard/integrations?oauthError=${encodeURIComponent(error)}`, origin));
}

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const stateParam = req.nextUrl.searchParams.get("state");
  const zohoError = req.nextUrl.searchParams.get("error");

  if (zohoError) return redirectWithError(origin, "zoho-declined");
  if (!code || !stateParam) return redirectWithError(origin, "zoho-missing-params");

  const state = verifyOAuthState(stateParam);
  if (!state || state.provider !== "ZOHO") return redirectWithError(origin, "zoho-invalid-state");

  try {
    const tokens = await exchangeCodeForTokens(code, origin);

    await db
      .insert(oauthConnections)
      .values({
        organizationId: state.organizationId,
        provider: "ZOHO",
        accessToken: encryptSecret(tokens.accessToken),
        refreshToken: encryptSecret(tokens.refreshToken),
        expiresAt: tokens.expiresAt,
        accountLabel: new URL(tokens.apiDomain).hostname,
        apiDomain: tokens.apiDomain,
        connectedByUserId: state.userId,
      })
      .onConflictDoUpdate({
        target: [oauthConnections.organizationId, oauthConnections.provider],
        set: {
          accessToken: encryptSecret(tokens.accessToken),
          refreshToken: encryptSecret(tokens.refreshToken),
          expiresAt: tokens.expiresAt,
          accountLabel: new URL(tokens.apiDomain).hostname,
          apiDomain: tokens.apiDomain,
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
      entityId: "zoho",
      detail: "Zoho CRM",
    });

    return NextResponse.redirect(new URL("/dashboard/integrations?connected=zoho", origin));
  } catch (err) {
    console.error("[zoho-oauth-callback]", err);
    return redirectWithError(origin, "zoho-connect-failed");
  }
}
