// The `state` parameter passed to a CRM's OAuth consent screen and read back
// on its callback.
//
// Its job is narrow but important: prove the callback request is a genuine
// continuation of an authorize request we issued a few minutes ago for this
// specific organization, not a request forged by someone who found the
// callback URL and guessed at it. It is not a session or a credential —
// just a signed, short-lived claim of "organizationId X asked to connect
// provider Y a moment ago".

import { createHmac, randomBytes, timingSafeEqual } from "crypto";

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes is generous for a consent screen

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("SESSION_SECRET is not set (or too short) — required to sign OAuth state.");
  }
  return secret;
}

export type OAuthState = {
  organizationId: string;
  provider: string;
  userId: string;
};

export function signOAuthState(state: OAuthState): string {
  const payload = JSON.stringify({ ...state, exp: Date.now() + STATE_TTL_MS, nonce: randomBytes(6).toString("hex") });
  const encoded = Buffer.from(payload, "utf8").toString("base64url");
  const mac = createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  return `${encoded}.${mac}`;
}

/** Returns the original state if the signature is valid and it hasn't expired, else null. */
export function verifyOAuthState(signed: string): OAuthState | null {
  const parts = signed.split(".");
  if (parts.length !== 2) return null;
  const [encoded, mac] = parts;

  const expectedMac = createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(expectedMac);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    if (typeof payload.organizationId !== "string" || typeof payload.provider !== "string") return null;
    return { organizationId: payload.organizationId, provider: payload.provider, userId: payload.userId };
  } catch {
    return null;
  }
}
