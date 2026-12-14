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
      .select({ id: users.id, role: users.role })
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
      // Changing the organisation's last active Owner to a lesser role
      // would leave nobody able to do Owner-only things (billing, security
      // settings) — same rule the remove-teammate flow already enforces.
      if (existing[0].role === "OWNER" && body.role !== "OWNER") {
        const owners = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.organizationId, user.organizationId), eq(users.role, "OWNER"), eq(users.active, true)));
        if (owners.length <= 1) {
          throw new ValidationError("An organisation needs at least one active Owner. Make someone else an Owner first.");
        }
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

// Removes a teammate from the organization. This is a soft delete on
// purpose: the user row is referenced from follow-ups, disputes, audit
// logs, uploads and more, so hard-deleting would either fail or erase
// history. Instead we deactivate the account, drop its credentials, and
// move the email to a tombstone so the real address is free to be invited
// again. The original email is kept in the audit record.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    const { id } = await params;

    if (id === user.id) {
      throw new ValidationError("You cannot remove your own account.");
    }

    const [target] = await db
      .select({ id: users.id, email: users.email, role: users.role, active: users.active })
      .from(users)
      .where(and(eq(users.id, id), eq(users.organizationId, user.organizationId)))
      .limit(1);
    if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (target.email.startsWith("removed-") && target.email.endsWith("@removed.invalid")) {
      throw new ValidationError("This user has already been removed.");
    }

    if (target.role === "OWNER") {
      const owners = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.organizationId, user.organizationId), eq(users.role, "OWNER"), eq(users.active, true)));
      if (owners.length <= 1) {
        throw new ValidationError("An organisation needs at least one active Owner. Make someone else an Owner first.");
      }
    }

    await db
      .update(users)
      .set({
        active: false,
        email: `removed-${target.id}@removed.invalid`,
        passwordHash: null,
        googleId: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id));

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "team.remove",
      entityType: "User",
      entityId: id,
      detail: `Removed ${target.email} (${target.role}) from the organisation`,
    });

    return NextResponse.json({ ok: true, releasedEmail: target.email });
  } catch (err) {
    return errorResponse(err);
  }
}
