import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { googleOAuthConfigured, buildAuthorizationUrl } from "@/lib/google-oauth";

const STATE_COOKIE = "duespilot_google_state";

export async function GET(req: NextRequest) {
  if (!googleOAuthConfigured()) {
    return NextResponse.json(
      {
        error:
          "Google Sign-In is not configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET — see src/lib/google-oauth.ts for setup steps.",
      },
      { status: 503 }
    );
  }

  const state = randomBytes(24).toString("hex");
  const url = buildAuthorizationUrl(req.nextUrl.origin, state);

  const res = NextResponse.redirect(url);
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10, // 10 minutes
  });
  return res;
}
