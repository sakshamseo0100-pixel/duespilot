import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { parseProvider, getConnection, deleteConnection } from "@/lib/oauth-connections";

export async function POST(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);

    const { provider: rawProvider } = await ctx.params;
    const provider = parseProvider(rawProvider);
    if (!provider) throw new ValidationError("Unknown provider.");

    const connection = await getConnection(user.organizationId, provider);
    if (!connection) return NextResponse.json({ ok: true }); // already disconnected

    await deleteConnection(user.organizationId, provider);

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "CRM_DISCONNECTED",
      entityType: "oauth_connection",
      entityId: provider.toLowerCase(),
      detail: connection.accountLabel ?? provider,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
