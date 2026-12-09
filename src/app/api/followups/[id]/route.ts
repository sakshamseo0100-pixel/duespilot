import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { followUps } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";

const STATUSES = [
  "PENDING", "SCHEDULED", "CONTACTED", "PROMISE_TO_PAY", "AWAITING_PAYMENT",
  "DISPUTED", "RESOLVED", "ESCALATED",
] as const;

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);
    const { id } = await params;

    const existing = await db
      .select({ id: followUps.id })
      .from(followUps)
      .where(and(eq(followUps.id, id), eq(followUps.organizationId, user.organizationId)))
      .limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ error: "Follow-up not found" }, { status: 404 });
    }

    const body = await req.json();
    const updates: Partial<typeof followUps.$inferInsert> = {};

    if (body.status !== undefined) {
      if (!STATUSES.includes(body.status)) {
        throw new ValidationError("Please fix the highlighted fields.", {
          status: "Invalid follow-up status.",
        });
      }
      updates.status = body.status;
      updates.lastContactAt = new Date();
    }
    if (body.promiseToPayDate !== undefined) {
      updates.promiseToPayDate = body.promiseToPayDate ? new Date(body.promiseToPayDate) : null;
    }
    if (body.nextAction !== undefined) updates.nextAction = body.nextAction || null;
    if (body.notes !== undefined) updates.notes = body.notes || null;
    if (body.assignedToId !== undefined) updates.assignedToId = body.assignedToId || null;
    if (body.priority !== undefined) updates.priority = body.priority;

    const [updated] = await db
      .update(followUps)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(followUps.id, id))
      .returning();

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "followup.update",
      entityType: "FollowUp",
      entityId: id,
      detail: body.status ? `Status -> ${body.status}` : undefined,
    });

    return NextResponse.json(updated);
  } catch (err) {
    return errorResponse(err);
  }
}
