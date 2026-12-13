import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { zohoOAuthConfigured, buildAuthorizationUrl } from "@/lib/zoho-oauth";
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

  if (!zohoOAuthConfigured()) {
    return NextResponse.redirect(new URL("/dashboard/integrations?oauthError=zoho-not-configured", req.nextUrl.origin));
  }

  const state = signOAuthState({ organizationId: user.organizationId, provider: "ZOHO", userId: user.id });
  return NextResponse.redirect(buildAuthorizationUrl(req.nextUrl.origin, state));
}
