// Google "Sign in with Google" (OAuth 2.0 authorization-code flow), kept
// dependency-light like the rest of src/lib/auth.ts — plain fetch calls to
// Google's endpoints, no SDK.
//
// SETUP REQUIRED before this works (the app runs fine without it — the
// "Continue with Google" button simply doesn't render until these are set):
//   1. Go to https://console.cloud.google.com/apis/credentials
//   2. Create an OAuth 2.0 Client ID of type "Web application".
//   3. Add an Authorized redirect URI:
//        https://<your-production-domain>/api/auth/google/callback
//      (and, for local dev: http://localhost:3000/api/auth/google/callback)
//   4. Set these environment variables (Vercel: Project Settings > Environment
//      Variables; locally: .env.local):
//        GOOGLE_CLIENT_ID=...
//        GOOGLE_CLIENT_SECRET=...
//      Optional: GOOGLE_REDIRECT_URI (defaults to `${request origin}/api/auth/google/callback`,
//      which is usually correct — set this explicitly only if you're behind a
//      proxy/custom domain where the inferred origin is wrong).

export function googleOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function getRedirectUri(origin: string): string {
  return process.env.GOOGLE_REDIRECT_URI ?? `${origin}/api/auth/google/callback`;
}

export function buildAuthorizationUrl(origin: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: getRedirectUri(origin),
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    prompt: "select_account",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export type GoogleProfile = {
  sub: string;
  email: string;
  email_verified: boolean;
  name: string;
};

export async function exchangeCodeForProfile(
  code: string,
  origin: string
): Promise<GoogleProfile> {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      code,
      grant_type: "authorization_code",
      redirect_uri: getRedirectUri(origin),
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`Google token exchange failed: ${tokenRes.status} ${await tokenRes.text()}`);
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error("Google token exchange returned no access_token.");
  }

  const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!profileRes.ok) {
    throw new Error(`Google userinfo fetch failed: ${profileRes.status}`);
  }

  const profile = (await profileRes.json()) as {
    sub: string;
    email: string;
    email_verified: boolean;
    name?: string;
  };

  return {
    sub: profile.sub,
    email: profile.email.toLowerCase(),
    email_verified: profile.email_verified,
    name: profile.name ?? profile.email,
  };
}
