import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { webhookEndpoints } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { WEBHOOK_EVENTS } from "@/lib/webhooks";

async function owned(organizationId: string, id: string) {
  const [row] = await db
    .select()
    .from(webhookEndpoints)
    .where(and(eq(webhookEndpoints.id, id), eq(webhookEndpoints.organizationId, organizationId)))
    .limit(1);
  if (!row) throw new ValidationError("That endpoint does not exist.");
  return row;
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    const { id } = await ctx.params;
    await owned(user.organizationId, id);

    const body = await req.json();
    const update: Partial<typeof webhookEndpoints.$inferInsert> = { updatedAt: new Date() };

    if (body.active !== undefined) {
      update.active = Boolean(body.active);
      // Re-enabling after a run of failures starts the count fresh, or the
      // endpoint would pause itself again on the next single failure.
      if (body.active) update.failureCount = 0;
    }
    if (body.events !== undefined) {
      const valid = (Array.isArray(body.events) ? body.events.map(String) : []).filter((e: string) =>
        (WEBHOOK_EVENTS as readonly string[]).includes(e)
      );
      if (!valid.length) throw new ValidationError("Choose at least one event.", { events: "Pick an event" });
      update.events = JSON.stringify(valid);
    }
    if (body.description !== undefined) {
      update.description = body.description ? String(body.description).slice(0, 200) : null;
    }

    await db.update(webhookEndpoints).set(update).where(eq(webhookEndpoints.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    const { id } = await ctx.params;
    const ep = await owned(user.organizationId, id);

    await db.delete(webhookEndpoints).where(eq(webhookEndpoints.id, id));

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "WEBHOOK_ENDPOINT_DELETED",
      entityType: "webhook_endpoint",
      entityId: id,
      detail: ep.url,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
