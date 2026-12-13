import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { inboundEndpoints, inboundReceipts } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { generateInboundToken, targetsFor, type InboundEntity } from "@/lib/inbound";
import { requireFeature } from "@/lib/subscription";

const MAX_ENDPOINTS = 10;

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    await requireFeature(user.organizationId, "CRM_INTEGRATIONS");

    const rows = await db
      .select()
      .from(inboundEndpoints)
      .where(eq(inboundEndpoints.organizationId, user.organizationId))
      .orderBy(desc(inboundEndpoints.createdAt));

    const receipts = await db
      .select()
      .from(inboundReceipts)
      .where(eq(inboundReceipts.organizationId, user.organizationId))
      .orderBy(desc(inboundReceipts.createdAt))
      .limit(40);

    return NextResponse.json({
      endpoints: rows.map((r) => ({
        id: r.id,
        name: r.name,
        token: r.token,
        entity: r.entity,
        mapping: r.mapping ? JSON.parse(r.mapping) : {},
        active: r.active,
        lastReceivedAt: r.lastReceivedAt,
        receivedCount: r.receivedCount,
      })),
      receipts: receipts.map((r) => ({
        id: r.id,
        endpointId: r.endpointId,
        status: r.status,
        message: r.message,
        payload: r.payload,
        createdAt: r.createdAt,
      })),
      targets: { CUSTOMER: targetsFor("CUSTOMER"), INVOICE: targetsFor("INVOICE") },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    await requireFeature(user.organizationId, "CRM_INTEGRATIONS");

    const body = await req.json();
    const name = String(body.name ?? "").trim();
    if (!name) throw new ValidationError("Give this connection a name.", { name: "Required" });

    const entity: InboundEntity = body.entity === "INVOICE" ? "INVOICE" : "CUSTOMER";

    const existing = await db
      .select({ id: inboundEndpoints.id })
      .from(inboundEndpoints)
      .where(eq(inboundEndpoints.organizationId, user.organizationId));
    if (existing.length >= MAX_ENDPOINTS) {
      throw new ValidationError(`You already have ${MAX_ENDPOINTS} connections. Delete one first.`);
    }

    const [created] = await db
      .insert(inboundEndpoints)
      .values({
        organizationId: user.organizationId,
        name: name.slice(0, 60),
        token: generateInboundToken(),
        entity,
      })
      .returning();

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "INBOUND_ENDPOINT_CREATED",
      entityType: "inbound_endpoint",
      entityId: created.id,
      detail: `${name} (${entity})`,
    });

    return NextResponse.json({ id: created.id, token: created.token }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
