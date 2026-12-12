// Outbound webhooks.
//
// This is what makes "integrate with anything" true without building a
// connector per platform: any system that can receive an HTTP POST — a
// customer's own ERP, Zapier, Make, n8n — gets told the moment something
// happens here.
//
// Two things matter more than the plumbing. Deliveries are signed, so a
// receiver can tell a real call from anyone who guessed the URL. And a
// failed delivery is recorded and retried rather than dropped, because a
// payment the other system never heard about is worse than a late one.

import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { db } from "@/db";
import { webhookEndpoints, webhookDeliveries } from "@/db/schema";
import { and, eq, lte, or, isNull, desc } from "drizzle-orm";

export const WEBHOOK_EVENTS = [
  "customer.created",
  "customer.updated",
  "invoice.created",
  "invoice.paid",
  "invoice.overdue",
  "payment.recorded",
  "promise.broken",
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export const EVENT_DESCRIPTIONS: Record<WebhookEvent, string> = {
  "customer.created": "A new customer was added.",
  "customer.updated": "A customer's details changed.",
  "invoice.created": "An invoice was raised.",
  "invoice.paid": "An invoice was settled in full.",
  "invoice.overdue": "An invoice passed its due date unpaid.",
  "payment.recorded": "A payment was recorded, however it was entered.",
  "promise.broken": "A promised payment date passed with the bill still open.",
};

export function generateSigningSecret(): string {
  return `whsec_${randomBytes(24).toString("base64url")}`;
}

/**
 * The signature a receiver should check.
 *
 * Timestamp is inside the signed string so a captured call cannot be
 * replayed later, and the receiver is told to reject anything older than a
 * few minutes.
 */
export function signPayload(secret: string, timestamp: number, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

/** For anyone building a receiver — and for our own tests. */
export function verifySignature(
  secret: string,
  timestamp: number,
  body: string,
  presented: string
): boolean {
  const expected = signPayload(secret, timestamp, body);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(presented, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function parseEvents(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((e): e is string => typeof e === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Queue an event for every endpoint of this org that wants it.
 *
 * Never throws: a webhook is a side effect of someone's real work, so a
 * failure here must not roll back the invoice they just created. Delivery
 * is attempted immediately and, if that fails, left for the retry sweep.
 */
export async function emitEvent(
  organizationId: string,
  event: WebhookEvent,
  data: Record<string, unknown>
): Promise<void> {
  try {
    const endpoints = await db
      .select()
      .from(webhookEndpoints)
      .where(and(eq(webhookEndpoints.organizationId, organizationId), eq(webhookEndpoints.active, true)));

    const wanted = endpoints.filter((e) => parseEvents(e.events).includes(event));
    if (!wanted.length) return;

    const payload = JSON.stringify({
      event,
      createdAt: new Date().toISOString(),
      data,
    });

    for (const ep of wanted) {
      const [delivery] = await db
        .insert(webhookDeliveries)
        .values({
          organizationId,
          endpointId: ep.id,
          event,
          payload,
          status: "PENDING",
          nextAttemptAt: new Date(),
        })
        .returning({ id: webhookDeliveries.id });

      // Try now, but do not make the caller wait on someone else's server.
      void attemptDelivery(delivery.id).catch(() => {});
    }
  } catch (err) {
    console.error("[webhooks] could not queue event", event, err);
  }
}

/** Wait after the nth failed attempt: 1m, 5m, 30m, 2h, 6h, then 6h. */
function backoffMs(attempts: number): number {
  const schedule = [60_000, 300_000, 1_800_000, 7_200_000, 21_600_000];
  // attempts is 1-based, so the first failure waits one minute rather than
  // skipping straight to five.
  return schedule[Math.min(Math.max(attempts - 1, 0), schedule.length - 1)];
}

const MAX_ATTEMPTS = 6;
const TIMEOUT_MS = 10_000;

export async function attemptDelivery(deliveryId: string): Promise<void> {
  const [delivery] = await db
    .select()
    .from(webhookDeliveries)
    .where(eq(webhookDeliveries.id, deliveryId))
    .limit(1);
  if (!delivery || delivery.status === "DELIVERED") return;

  const [endpoint] = await db
    .select()
    .from(webhookEndpoints)
    .where(eq(webhookEndpoints.id, delivery.endpointId))
    .limit(1);
  if (!endpoint || !endpoint.active) return;

  const attempts = delivery.attempts + 1;
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signPayload(endpoint.signingSecret, timestamp, delivery.payload);

  let responseCode: number | null = null;
  let error: string | null = null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetch(endpoint.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "DuesPilot-Webhooks/1",
        "X-DuesPilot-Event": delivery.event,
        "X-DuesPilot-Delivery": delivery.id,
        "X-DuesPilot-Timestamp": String(timestamp),
        "X-DuesPilot-Signature": `sha256=${signature}`,
      },
      body: delivery.payload,
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    responseCode = res.status;
    if (!res.ok) error = `Endpoint returned ${res.status}.`;
  } catch (err) {
    error = err instanceof Error ? (err.name === "AbortError" ? "Timed out after 10s." : err.message) : "Request failed.";
  }

  const ok = responseCode !== null && responseCode >= 200 && responseCode < 300;
  const giveUp = !ok && attempts >= MAX_ATTEMPTS;

  await db
    .update(webhookDeliveries)
    .set({
      attempts,
      responseCode,
      error: ok ? null : error,
      status: ok ? "DELIVERED" : giveUp ? "FAILED" : "PENDING",
      nextAttemptAt: ok || giveUp ? null : new Date(Date.now() + backoffMs(attempts)),
      updatedAt: new Date(),
    })
    .where(eq(webhookDeliveries.id, delivery.id));

  // An endpoint that has failed many times in a row is almost always gone
  // for good. Pausing it stops us hammering a dead server, and the owner is
  // shown that it is paused rather than left wondering why nothing arrives.
  const failureCount = ok ? 0 : endpoint.failureCount + 1;
  await db
    .update(webhookEndpoints)
    .set({
      failureCount,
      lastStatus: responseCode,
      lastAttemptAt: new Date(),
      active: failureCount >= 20 ? false : endpoint.active,
      updatedAt: new Date(),
    })
    .where(eq(webhookEndpoints.id, endpoint.id));
}

/** Called by the cron sweep: retry everything that has come due. */
export async function retryDueDeliveries(limit = 50): Promise<{ attempted: number }> {
  const due = await db
    .select({ id: webhookDeliveries.id })
    .from(webhookDeliveries)
    .where(
      and(
        eq(webhookDeliveries.status, "PENDING"),
        or(isNull(webhookDeliveries.nextAttemptAt), lte(webhookDeliveries.nextAttemptAt, new Date()))
      )
    )
    .orderBy(desc(webhookDeliveries.createdAt))
    .limit(limit);

  for (const d of due) {
    await attemptDelivery(d.id);
  }
  return { attempted: due.length };
}
