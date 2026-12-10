import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { organizations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const [org] = await db.select().from(organizations).where(eq(organizations.id, user.organizationId)).limit(1);
    return NextResponse.json({ name: org?.name ?? null, phone: org?.phone ?? null });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);

    const body = await req.json();
    const name = String(body.name ?? "").trim();
    if (!name) throw new ValidationError("Please fix the highlighted fields.", { name: "Organization name cannot be empty." });
    const phone = body.phone !== undefined ? String(body.phone).trim() || null : undefined;

    const [updated] = await db
      .update(organizations)
      .set({ name, ...(phone !== undefined ? { phone } : {}), updatedAt: new Date() })
      .where(eq(organizations.id, user.organizationId))
      .returning();

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "org.update",
      entityType: "Organization",
      entityId: user.organizationId,
      detail: `Renamed to ${name}`,
    });

    return NextResponse.json(updated);
  } catch (err) {
    return errorResponse(err);
  }
}
