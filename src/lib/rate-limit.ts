// Simple in-process sliding-window rate limiter.
//
// KNOWN LIMITATION: this state lives in the Node process's memory. It works
// correctly for a single long-running server (e.g. a traditional Node host)
// but is reset on every cold start and is NOT shared across multiple
// serverless instances (e.g. several concurrent Vercel functions). For
// production-grade protection against distributed brute-force attempts,
// replace this with a shared store such as Upstash Redis (`@upstash/ratelimit`)
// keyed the same way. Documented in the Phase 2 deliverable report.

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

// Opportunistic cleanup so the map doesn't grow unbounded.
function sweep(now: number) {
  if (buckets.size < 5000) return;
  for (const [key, b] of buckets) {
    if (b.resetAt <= now) buckets.delete(key);
  }
}

/**
 * Returns { allowed: true } if `key` has made fewer than `limit` calls in
 * the current `windowMs` window, otherwise { allowed: false, retryAfterMs }.
 */
export function rateLimit(key: string, limit: number, windowMs: number): { allowed: boolean; retryAfterMs?: number } {
  const now = Date.now();
  sweep(now);
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }
  if (existing.count >= limit) {
    return { allowed: false, retryAfterMs: existing.resetAt - now };
  }
  existing.count += 1;
  return { allowed: true };
}
