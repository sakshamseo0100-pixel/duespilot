import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { hubspotOAuthConfigured, buildAuthorizationUrl } from "@/lib/hubspot-oauth";
import { signOAuthState } from "@/lib/oauth-state";
import { hasFeature } from "@/lib/subscription";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.nextUrl.origin));
  try {
    requireRole(user, CAN_MANAGE_TEAM);
  } catch {
    return NextResponse.redirect(new URL("/dashboard/integrations?oauthError=not-authorized", req.nextUrl.origin));
  }

  if (!(await hasFeature(user.organizationId, "CRM_INTEGRATIONS"))) {
    return NextResponse.redirect(new URL("/dashboard/integrations?oauthError=plan-upgrade-required", req.nextUrl.origin));
  }

  if (!hubspotOAuthConfigured()) {
    return NextResponse.redirect(new URL("/dashboard/integrations?oauthError=hubspot-not-configured", req.nextUrl.origin));
  }

  const state = signOAuthState({ organizationId: user.organizationId, provider: "HUBSPOT", userId: user.id });
  return NextResponse.redirect(buildAuthorizationUrl(req.nextUrl.origin, state));
}
