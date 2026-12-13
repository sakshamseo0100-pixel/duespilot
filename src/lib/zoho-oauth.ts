// "Connect to Zoho CRM" — same one-click, pull-only idea as
// src/lib/hubspot-oauth.ts; see that file's comment for why pulling beats
// the webhook-based entry already in the integrations catalog.
//
// Zoho runs separate data centers per region (.com, .in, .eu, .com.au, …),
// and the accounts host used to authorize MUST be the same one used for
// every later call. ZOHO_ACCOUNTS_DOMAIN lets this be changed for an org
// whose Zoho account is not on the Indian data center; it defaults to .in
// since that is where this product's customers are.
//
// SETUP REQUIRED before this works (the app runs fine without it — the
// "Connect to Zoho" button says so until these are set):
//   1. Go to https://api-console.zoho.in (or .com/.eu to match your Zoho
//      account's data center) and create a "Server-based Application".
//   2. Add this redirect URL:
//        https://<your-production-domain>/api/integrations/oauth/zoho/callback
//      (and, for local dev: http://localhost:3000/api/integrations/oauth/zoho/callback)
//   3. Set these environment variables (Vercel: Project Settings > Environment
//      Variables; locally: .env.local):
//        ZOHO_OAUTH_CLIENT_ID=...
//        ZOHO_OAUTH_CLIENT_SECRET=...
//      Optional: ZOHO_ACCOUNTS_DOMAIN (defaults to accounts.zoho.in).

export const ZOHO_SCOPE = "ZohoCRM.modules.contacts.READ";

export function zohoAccountsDomain(): string {
  return process.env.ZOHO_ACCOUNTS_DOMAIN ?? "accounts.zoho.in";
}

export function zohoOAuthConfigured(): boolean {
  return Boolean(process.env.ZOHO_OAUTH_CLIENT_ID && process.env.ZOHO_OAUTH_CLIENT_SECRET);
}

export function getRedirectUri(origin: string): string {
  return process.env.ZOHO_OAUTH_REDIRECT_URI ?? `${origin}/api/integrations/oauth/zoho/callback`;
}

export function buildAuthorizationUrl(origin: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.ZOHO_OAUTH_CLIENT_ID ?? "",
    redirect_uri: getRedirectUri(origin),
    response_type: "code",
    access_type: "offline", // required to get a refresh_token back at all
    prompt: "consent",
    scope: ZOHO_SCOPE,
    state,
  });
  return `https://${zohoAccountsDomain()}/oauth/v2/auth?${params.toString()}`;
}

export type ZohoTokens = { accessToken: string; refreshToken: string; expiresAt: Date; apiDomain: string };

async function parseTokenResponse(res: Response): Promise<Omit<ZohoTokens, "refreshToken"> & { refreshToken?: string }> {
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    api_domain?: string;
    error?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(`Zoho token request failed: ${res.status} ${data.error ?? JSON.stringify(data)}`);
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: new Date(Date.now() + (data.expires_in ?? 3600) * 1000),
    apiDomain: data.api_domain ?? `https://www.zohoapis${zohoAccountsDomain().replace("accounts.zoho", "")}`,
  };
}

export async function exchangeCodeForTokens(code: string, origin: string): Promise<ZohoTokens> {
  const res = await fetch(`https://${zohoAccountsDomain()}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: process.env.ZOHO_OAUTH_CLIENT_ID ?? "",
      client_secret: process.env.ZOHO_OAUTH_CLIENT_SECRET ?? "",
      redirect_uri: getRedirectUri(origin),
      code,
    }),
  });
  const parsed = await parseTokenResponse(res);
  if (!parsed.refreshToken) {
    throw new Error("Zoho did not return a refresh token — re-connect with access_type=offline and prompt=consent.");
  }
  return parsed as ZohoTokens;
}

/** Refresh tokens don't change on refresh — Zoho only ever returns a new access token. */
export async function refreshTokens(refreshToken: string): Promise<Omit<ZohoTokens, "refreshToken">> {
  const res = await fetch(`https://${zohoAccountsDomain()}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: process.env.ZOHO_OAUTH_CLIENT_ID ?? "",
      client_secret: process.env.ZOHO_OAUTH_CLIENT_SECRET ?? "",
      refresh_token: refreshToken,
    }),
  });
  return parseTokenResponse(res);
}

export type ZohoContact = { id: string; [key: string]: unknown };

/** Up to `limit` contacts (capped at 200 per call — press "Sync now" again for more). */
export async function fetchContacts(accessToken: string, apiDomain: string, limit = 200): Promise<ZohoContact[]> {
  const out: ZohoContact[] = [];
  let page = 1;
  const perPage = 100;

  while (out.length < limit) {
    const params = new URLSearchParams({
      fields: "id,Account_Name,Phone,Email,Mailing_City,First_Name,Last_Name",
      per_page: String(perPage),
      page: String(page),
    });
    const res = await fetch(`${apiDomain}/crm/v2/Contacts?${params.toString()}`, {
      headers: { Authorization: `Zoho-oauthtoken ${accessToken}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 204) break; // Zoho's "no more records" response
    if (!res.ok) {
      throw new Error(`Zoho contacts fetch failed: ${res.status} ${await res.text()}`);
    }
    const data = (await res.json()) as { data?: ZohoContact[]; info?: { more_records?: boolean } };
    out.push(...(data.data ?? []));
    if (!data.info?.more_records) break;
    page++;
  }

  return out.slice(0, limit);
}
