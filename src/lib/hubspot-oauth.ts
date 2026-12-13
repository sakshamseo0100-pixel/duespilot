// "Connect to HubSpot" — one-click, OAuth-based, pull-only.
//
// This exists alongside the older webhook-based HubSpot entry in
// src/lib/integrations-catalog.ts (kind "inbound"), not in place of it: that
// one needs HubSpot's "Send a webhook" workflow action, which only appears
// on Data Hub Professional/Enterprise. Reading contacts via the CRM API
// instead works on every plan, including free — so this is the path most
// customers should actually use, and the webhook route stays for anyone who
// specifically wants push-based, real-time sync and already has the plan
// for it.
//
// SETUP REQUIRED before this works (the app runs fine without it — the
// "Connect to HubSpot" button says so until these are set):
//   1. Go to https://developers.hubspot.com/ and create a Public App.
//   2. Under Auth, add this redirect URL:
//        https://<your-production-domain>/api/integrations/oauth/hubspot/callback
//      (and, for local dev: http://localhost:3000/api/integrations/oauth/hubspot/callback)
//   3. Under Scopes, add: crm.objects.contacts.read
//   4. Set these environment variables (Vercel: Project Settings > Environment
//      Variables; locally: .env.local):
//        HUBSPOT_OAUTH_CLIENT_ID=...
//        HUBSPOT_OAUTH_CLIENT_SECRET=...

export const HUBSPOT_SCOPE = "crm.objects.contacts.read";

export function hubspotOAuthConfigured(): boolean {
  return Boolean(process.env.HUBSPOT_OAUTH_CLIENT_ID && process.env.HUBSPOT_OAUTH_CLIENT_SECRET);
}

export function getRedirectUri(origin: string): string {
  return process.env.HUBSPOT_OAUTH_REDIRECT_URI ?? `${origin}/api/integrations/oauth/hubspot/callback`;
}

export function buildAuthorizationUrl(origin: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.HUBSPOT_OAUTH_CLIENT_ID ?? "",
    redirect_uri: getRedirectUri(origin),
    scope: HUBSPOT_SCOPE,
    state,
  });
  return `https://app.hubspot.com/oauth/authorize?${params.toString()}`;
}

export type HubspotTokens = { accessToken: string; refreshToken: string; expiresAt: Date };

async function parseTokenResponse(res: Response): Promise<HubspotTokens> {
  if (!res.ok) {
    throw new Error(`HubSpot token request failed: ${res.status} ${await res.text()}`);
  }
  const data = (await res.json()) as { access_token: string; refresh_token: string; expires_in: number };
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: new Date(Date.now() + data.expires_in * 1000),
  };
}

export async function exchangeCodeForTokens(code: string, origin: string): Promise<HubspotTokens> {
  const res = await fetch("https://api.hubapi.com/oauth/v1/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: process.env.HUBSPOT_OAUTH_CLIENT_ID ?? "",
      client_secret: process.env.HUBSPOT_OAUTH_CLIENT_SECRET ?? "",
      redirect_uri: getRedirectUri(origin),
      code,
    }),
  });
  return parseTokenResponse(res);
}

export async function refreshTokens(refreshToken: string): Promise<HubspotTokens> {
  const res = await fetch("https://api.hubapi.com/oauth/v1/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: process.env.HUBSPOT_OAUTH_CLIENT_ID ?? "",
      client_secret: process.env.HUBSPOT_OAUTH_CLIENT_SECRET ?? "",
      refresh_token: refreshToken,
    }),
  });
  return parseTokenResponse(res);
}

/** The portal's own domain, shown in the UI so an owner can tell which HubSpot account this is. */
export async function fetchAccountLabel(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch(`https://api.hubapi.com/oauth/v1/access-tokens/${accessToken}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { hub_domain?: string; hub_id?: number };
    return data.hub_domain ?? (data.hub_id ? `Portal ${data.hub_id}` : null);
  } catch {
    return null;
  }
}

export type HubspotContact = {
  id: string;
  properties: Record<string, string | null>;
};

/** Up to `limit` contacts (capped at 200 per call — press "Sync now" again for more). */
export async function fetchContacts(accessToken: string, limit = 200): Promise<HubspotContact[]> {
  const params = new URLSearchParams({
    limit: String(Math.min(limit, 100)),
    properties: "company,phone,email,city,firstname,lastname",
  });
  const out: HubspotContact[] = [];
  let after: string | undefined;

  while (out.length < limit) {
    if (after) params.set("after", after);
    const res = await fetch(`https://api.hubapi.com/crm/v3/objects/contacts?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw new Error(`HubSpot contacts fetch failed: ${res.status} ${await res.text()}`);
    }
    const data = (await res.json()) as { results: HubspotContact[]; paging?: { next?: { after: string } } };
    out.push(...data.results);
    after = data.paging?.next?.after;
    if (!after) break;
  }

  return out.slice(0, limit);
}
