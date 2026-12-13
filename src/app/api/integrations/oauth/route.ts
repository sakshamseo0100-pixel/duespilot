import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";
import { listConnections } from "@/lib/oauth-connections";

// What the Integrations page needs to show connected state — never the
// tokens themselves.
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const rows = await listConnections(user.organizationId);
    return NextResponse.json({
      connections: rows.map((r) => ({
        provider: r.provider,
        accountLabel: r.accountLabel,
        lastSyncedAt: r.lastSyncedAt,
        lastSyncError: r.lastSyncError,
        connectedAt: r.createdAt,
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
