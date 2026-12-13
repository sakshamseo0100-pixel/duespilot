import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { webhookEndpoints, webhookDeliveries } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { generateSigningSecret, WEBHOOK_EVENTS, type WebhookEvent } from "@/lib/webhooks";
import { requireFeature } from "@/lib/subscription";

const MAX_ENDPOINTS = 10;

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    await requireFeature(user.organizationId, "DEVELOPER_API");

    const rows = await db
      .select()
      .from(webhookEndpoints)
      .where(eq(webhookEndpoints.organizationId, user.organizationId))
      .orderBy(desc(webhookEndpoints.createdAt));

    const recent = await db
      .select({
        id: webhookDeliveries.id,
        endpointId: webhookDeliveries.endpointId,
        event: webhookDeliveries.event,
        status: webhookDeliveries.status,
        attempts: webhookDeliveries.attempts,
        responseCode: webhookDeliveries.responseCode,
        error: webhookDeliveries.error,
        createdAt: webhookDeliveries.createdAt,
      })
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.organizationId, user.organizationId))
      .orderBy(desc(webhookDeliveries.createdAt))
      .limit(25);

    return NextResponse.json({
      endpoints: rows.map((r) => ({
        id: r.id,
        url: r.url,
        description: r.description,
        events: safeEvents(r.events),
        active: r.active,
        failureCount: r.failureCount,
        lastStatus: r.lastStatus,
        lastAttemptAt: r.lastAttemptAt,
        // Shown so the receiver can be configured; it is not a credential
        // for reaching us, only for verifying that a call came from us.
        signingSecret: r.signingSecret,
      })),
      deliveries: recent,
      availableEvents: WEBHOOK_EVENTS,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

function safeEvents(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    await requireFeature(user.organizationId, "DEVELOPER_API");

    const body = await req.json();
    const url = String(body.url ?? "").trim();

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new ValidationError("That is not a valid URL.", { url: "Must start with https://" });
    }
    // Plain HTTP would send the payload, and the signature, in clear.
    if (parsed.protocol !== "https:") {
      throw new ValidationError("Webhook URLs must use https.", { url: "Must start with https://" });
    }
    // Deliveries are made by our own server, so a URL pointing back inside
    // our network would let anyone use this as a proxy to reach things they
    // cannot reach themselves.
    const host = parsed.hostname.toLowerCase();
    const isLocal =
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host === "[::1]" ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^169\.254\./.test(host);
    if (isLocal) {
      throw new ValidationError("That address is on a private network and cannot be reached from our servers.", {
        url: "Use a public https address",
      });
    }

    const events: string[] = Array.isArray(body.events) ? body.events.map(String) : [];
    const valid = events.filter((e) => (WEBHOOK_EVENTS as readonly string[]).includes(e)) as WebhookEvent[];
    if (!valid.length) throw new ValidationError("Choose at least one event to send.", { events: "Pick an event" });

    const existing = await db
      .select({ id: webhookEndpoints.id })
      .from(webhookEndpoints)
      .where(eq(webhookEndpoints.organizationId, user.organizationId));
    if (existing.length >= MAX_ENDPOINTS) {
      throw new ValidationError(`You already have ${MAX_ENDPOINTS} endpoints. Delete one first.`);
    }

    const [created] = await db
      .insert(webhookEndpoints)
      .values({
        organizationId: user.organizationId,
        url,
        description: body.description ? String(body.description).slice(0, 200) : null,
        signingSecret: generateSigningSecret(),
        events: JSON.stringify(valid),
      })
      .returning();

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "WEBHOOK_ENDPOINT_CREATED",
      entityType: "webhook_endpoint",
      entityId: created.id,
      detail: `${url} (${valid.join(", ")})`,
    });

    return NextResponse.json({ id: created.id, signingSecret: created.signingSecret }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
