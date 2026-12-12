import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { apiKeys } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";

// Revoke, never delete: what a key did stays attributable to it afterwards.
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    const { id } = await ctx.params;

    const [key] = await db
      .select()
      .from(apiKeys)
      .where(and(eq(apiKeys.id, id), eq(apiKeys.organizationId, user.organizationId)))
      .limit(1);
    if (!key) throw new ValidationError("That key does not exist.");
    if (key.revokedAt) return NextResponse.json({ ok: true });

    await db.update(apiKeys).set({ revokedAt: new Date() }).where(eq(apiKeys.id, id));

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "API_KEY_REVOKED",
      entityType: "api_key",
      entityId: id,
      detail: key.name,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
