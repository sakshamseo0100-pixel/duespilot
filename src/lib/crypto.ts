// Encrypting secrets we have to store and later use ourselves — OAuth
// access/refresh tokens for a connected CRM, specifically. Unlike a
// password or an API key, these cannot be one-way hashed: we need the
// plaintext back to call HubSpot/Zoho on the organization's behalf. So
// instead of storing them in the clear, they are encrypted at rest with
// AES-256-GCM.
//
// The key is derived from SESSION_SECRET (already required in every
// environment — see src/lib/auth.ts) via SHA-256 with a fixed, distinct
// context string, rather than adding yet another required secret someone
// has to remember to set before this feature works. A compromise of one
// does not hand over the other: they are different 32-byte outputs of the
// same source secret, not the same value reused.

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

function getKey(): Buffer {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "SESSION_SECRET is not set (or too short) — required to encrypt OAuth tokens. See docs/DEPLOYMENT.md."
    );
  }
  return createHash("sha256").update(`duespilot-oauth-token-key:${secret}`).digest();
}

const IV_LENGTH = 12; // GCM standard

/** Encrypts a secret for storage. Returns "v1:<iv>:<authTag>:<ciphertext>", all base64. */
export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return ["v1", iv.toString("base64"), authTag.toString("base64"), ciphertext.toString("base64")].join(":");
}

/** Reverses encryptSecret. Throws if the value is malformed or the key doesn't match. */
export function decryptSecret(encoded: string): string {
  const parts = encoded.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Unrecognized encrypted-secret format.");
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const ciphertext = Buffer.from(dataB64, "base64");
  const decipher = createDecipheriv("aes-256-gcm", getKey(), iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString("utf8");
}
