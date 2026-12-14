// Authentication for the public API.
//
// Separate from the dashboard's session auth on purpose: a key belongs to an
// organization rather than a person, carries its own scope, and must keep
// working when the person who created it leaves.
//
// Keys are stored only as a SHA-256 hash. A database dump, a log line or a
// support screenshot is then not enough to act as the customer — the same
// reason passwords are not stored in clear.

import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { apiKeys, organizations } from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { rateLimit } from "@/lib/rate-limit";
import { LimitExceededError, FeatureNotAvailableError } from "@/lib/subscription";
import { planDisplayName } from "@/lib/plans";

export type ApiScope = "READ" | "READ_WRITE";

export type ApiCaller = {
  organizationId: string;
  keyId: string;
  scope: ApiScope;
};

const PREFIX = "dp_live_";

/** A new key plus the hash to store. The plaintext is never persisted. */
export function generateApiKey(): { key: string; hash: string; prefix: string } {
  const secret = randomBytes(24).toString("base64url");
  const key = `${PREFIX}${secret}`;
  return { key, hash: hashKey(key), prefix: key.slice(0, PREFIX.length + 6) };
}

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export class ApiAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

function extractKey(req: NextRequest): string | null {
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return auth.slice(7).trim();
  // Some integration tools cannot set an Authorization header, so a
  // dedicated header is accepted too. Never a query parameter: those end up
  // in server logs, browser history and referrer headers.
  const header = req.headers.get("x-api-key");
  return header?.trim() || null;
}

/**
 * Resolve the caller behind a request, or throw.
 *
 * `required` is the scope the endpoint needs: a READ key calling a write
 * endpoint is a 403, not a 401 — the key is valid, it just may not do that.
 */
export async function authenticateApiRequest(
  req: NextRequest,
  required: ApiScope = "READ"
): Promise<ApiCaller> {
  const presented = extractKey(req);
  if (!presented) {
    throw new ApiAuthError("Missing API key. Send it as `Authorization: Bearer <key>`.");
  }
  if (!presented.startsWith(PREFIX)) {
    throw new ApiAuthError("That does not look like a DuesPilot API key.");
  }

  // Rate limit on the key's hash rather than the raw key, so nothing
  // sensitive reaches an in-memory map or an error message.
  const hash = hashKey(presented);
  const limited = rateLimit(`api:${hash}`, 120, 60_000);
  if (!limited.allowed) {
    throw new ApiAuthError("Rate limit exceeded — 120 requests per minute per key.", 429);
  }

  const [row] = await db
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.keyHash, hash), isNull(apiKeys.revokedAt)))
    .limit(1);

  if (!row) throw new ApiAuthError("Invalid or revoked API key.");

  // Constant-time compare of the hashes. The lookup above already matched,
  // so this guards only against a timing signal on near-miss hashes; it is
  // cheap and removes the question.
  const a = Buffer.from(row.keyHash, "hex");
  const b = Buffer.from(hash, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new ApiAuthError("Invalid or revoked API key.");
  }

  if (required === "READ_WRITE" && row.scope !== "READ_WRITE") {
    throw new ApiAuthError("This key is read-only. Create a read/write key to make changes.", 403);
  }

  // A suspended organization must not be reachable through the API either,
  // or the dashboard block would be trivially bypassed.
  const [org] = await db
    .select({ status: organizations.status })
    .from(organizations)
    .where(eq(organizations.id, row.organizationId))
    .limit(1);
  if (org?.status === "SUSPENDED") {
    throw new ApiAuthError("This organization's account is suspended.", 403);
  }

  // Best-effort: a failed timestamp update must not fail the request.
  db.update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiKeys.id, row.id))
    .catch(() => {});

  return { organizationId: row.organizationId, keyId: row.id, scope: row.scope as ApiScope };
}

/** Errors in the shape the public API documents. */
export function apiError(err: unknown): NextResponse {
  if (err instanceof ApiAuthError) {
    return NextResponse.json({ error: { message: err.message } }, { status: err.status });
  }
  // A plan limit is a real, actionable answer, not a server fault. Returned
  // as 402 with the numbers so an integration can report it rather than
  // retrying forever against a cap that will not move.
  if (err instanceof LimitExceededError) {
    return NextResponse.json(
      {
        error: {
          code: "LIMIT_EXCEEDED",
          message: err.message,
          resource: err.resource,
          limit: err.limit,
          current: err.current,
          plan: err.currentPlan,
        },
      },
      { status: 402 }
    );
  }
  // Same plan-gating used by the dashboard, shaped for the public API.
  if (err instanceof FeatureNotAvailableError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          feature: err.feature,
          requiredPlan: err.requiredPlan,
          requiredPlanName: planDisplayName(err.requiredPlan),
        },
      },
      { status: 403 }
    );
  }

  if (err && typeof err === "object" && "message" in err && "fields" in err) {
    const e = err as { message: string; fields?: Record<string, string> };
    return NextResponse.json({ error: { message: e.message, fields: e.fields } }, { status: 400 });
  }
  // Nothing internal is echoed back: a stack trace or a driver message in an
  // API response tells an attacker about the inside of the system.
  console.error("[api/v1]", err);
  return NextResponse.json({ error: { message: "Something went wrong handling that request." } }, { status: 500 });
}

/** Cursor-free paging: simple, and stable enough for ordered-by-id reads. */
export function parsePaging(req: NextRequest): { limit: number; offset: number } {
  const sp = req.nextUrl.searchParams;
  const rawLimit = Number(sp.get("limit") ?? 50);
  const rawOffset = Number(sp.get("offset") ?? 0);
  return {
    limit: Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200) : 50,
    offset: Number.isFinite(rawOffset) ? Math.max(Math.trunc(rawOffset), 0) : 0,
  };
}
