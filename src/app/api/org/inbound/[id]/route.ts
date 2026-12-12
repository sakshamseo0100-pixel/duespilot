import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { inboundEndpoints } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { generateInboundToken, missingRequiredTargets, targetsFor, type InboundEntity } from "@/lib/inbound";

async function owned(organizationId: string, id: string) {
  const [row] = await db
    .select()
    .from(inboundEndpoints)
    .where(and(eq(inboundEndpoints.id, id), eq(inboundEndpoints.organizationId, organizationId)))
    .limit(1);
  if (!row) throw new ValidationError("That connection does not exist.");
  return row;
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    const { id } = await ctx.params;
    const ep = await owned(user.organizationId, id);

    const body = await req.json();
    const update: Partial<typeof inboundEndpoints.$inferInsert> = { updatedAt: new Date() };

    if (body.name !== undefined) {
      const n = String(body.name).trim();
      if (!n) throw new ValidationError("Give this connection a name.", { name: "Required" });
      update.name = n.slice(0, 60);
    }

    if (body.mapping !== undefined) {
      const incoming = (body.mapping ?? {}) as Record<string, unknown>;
      const allowed = new Set(targetsFor(ep.entity as InboundEntity).map((t) => t.key));
      const clean: Record<string, string> = {};
      for (const [k, v] of Object.entries(incoming)) {
        if (!allowed.has(k)) continue;
        const path = String(v ?? "").trim();
        if (path) clean[k] = path;
      }
      update.mapping = JSON.stringify(clean);
    }

    if (body.active !== undefined) {
      const wantActive = Boolean(body.active);
      if (wantActive) {
        // Activating with a required field unmapped would mean every payload
        // is rejected, which reads as "the integration is broken" rather
        // than "it was never finished". Refuse, and say which field.
        const mapping = update.mapping ? JSON.parse(update.mapping) : ep.mapping ? JSON.parse(ep.mapping) : {};
        const missing = missingRequiredTargets(ep.entity as InboundEntity, mapping);
        if (missing.length) {
          throw new ValidationError(
            `Map ${missing.join(" and ")} before switching this on — without it every payload would be rejected.`
          );
        }
      }
      update.active = wantActive;
    }

    if (body.rotateToken) {
      update.token = generateInboundToken();
      // A rotated URL is a different URL, so anything still posting to the
      // old one must be updated. Switching off makes that obvious rather
      // than leaving a silently dead connection.
      update.active = false;
    }

    const [saved] = await db
      .update(inboundEndpoints)
      .set(update)
      .where(eq(inboundEndpoints.id, id))
      .returning();

    return NextResponse.json({ id: saved.id, token: saved.token, active: saved.active });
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

    await db.delete(inboundEndpoints).where(eq(inboundEndpoints.id, id));

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "INBOUND_ENDPOINT_DELETED",
      entityType: "inbound_endpoint",
      entityId: id,
      detail: ep.name,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
