import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";
import { ensurePortalToken, portalUrl } from "@/lib/portal";

// Returns (minting on first use) the customer's self-service portal link.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const { id } = await params;
    const [row] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.id, id), eq(customers.organizationId, user.organizationId)))
      .limit(1);
    if (!row) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    const token = await ensurePortalToken(id);
    return NextResponse.json({ url: portalUrl(token) });
  } catch (err) {
    return errorResponse(err);
  }
}
