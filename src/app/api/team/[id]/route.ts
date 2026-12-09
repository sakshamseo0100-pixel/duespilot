import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";

const ROLES = ["OWNER", "ADMIN", "FINANCE_MANAGER", "ACCOUNTS_EXECUTIVE", "READ_ONLY"] as const;

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    const { id } = await params;

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, id), eq(users.organizationId, user.organizationId)))
      .limit(1);
    if (existing.length === 0) return NextResponse.json({ error: "User not found" }, { status: 404 });

    const body = await req.json();
    const updates: Partial<typeof users.$inferInsert> = {};

    if (body.role !== undefined) {
      if (!ROLES.includes(body.role)) {
        throw new ValidationError("Please fix the highlighted fields.", { role: "Invalid role." });
      }
      updates.role = body.role;
    }
    if (body.active !== undefined) {
      if (id === user.id && body.active === false) {
        throw new ValidationError("You cannot deactivate your own account.");
      }
      updates.active = Boolean(body.active);
    }

    const [updated] = await db
      .update(users)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "team.update",
      entityType: "User",
      entityId: id,
      detail: JSON.stringify(body),
    });

    return NextResponse.json({
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      active: updated.active,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
