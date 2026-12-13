import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { disputes, invoices } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { requireFeature } from "@/lib/subscription";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { computeEffectiveStatus } from "@/lib/invoices";
import { notify } from "@/lib/notifications";

const STATUSES = ["OPEN", "UNDER_REVIEW", "AWAITING_CUSTOMER", "RESOLVED", "REJECTED"] as const;

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);
    await requireFeature(user.organizationId, "DISPUTES_MANAGEMENT");
    const { id } = await params;

    const existingRows = await db
      .select()
      .from(disputes)
      .where(and(eq(disputes.id, id), eq(disputes.organizationId, user.organizationId)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return NextResponse.json({ error: "Dispute not found" }, { status: 404 });

    const body = await req.json();
    const updates: Partial<typeof disputes.$inferInsert> = {};

    if (body.status !== undefined) {
      if (!STATUSES.includes(body.status)) {
        throw new ValidationError("Please fix the highlighted fields.", { status: "Invalid status." });
      }
      updates.status = body.status;
    }
    if (body.resolutionNotes !== undefined) updates.resolutionNotes = body.resolutionNotes || null;
    if (body.nextActionDate !== undefined) {
      updates.nextActionDate = body.nextActionDate ? new Date(body.nextActionDate) : null;
    }
    if (body.assignedToId !== undefined) updates.assignedToId = body.assignedToId || null;

    const [updated] = await db
      .update(disputes)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(disputes.id, id))
      .returning();

    // Resolving or rejecting a dispute releases the invoice back to its
    // computed status (paid / partially-paid / overdue / unpaid) rather than
    // leaving it stuck on DISPUTED forever.
    if (body.status === "RESOLVED" || body.status === "REJECTED") {
      const invRows = await db
        .select({
          id: invoices.id,
          amount: invoices.amount,
          dueDate: invoices.dueDate,
          allocated: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = "invoices"."id"), 0)`,
        })
        .from(invoices)
        .where(eq(invoices.id, existing.invoiceId))
        .limit(1);
      const inv = invRows[0];
      if (inv) {
        const nextStatus = computeEffectiveStatus({
          amount: inv.amount,
          allocated: inv.allocated,
          dueDate: inv.dueDate,
          manualStatus: "UNPAID", // force recompute away from DISPUTED
        });
        await db
          .update(invoices)
          .set({ status: nextStatus, updatedAt: new Date() })
          .where(eq(invoices.id, existing.invoiceId));
      }
    }

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "dispute.update",
      entityType: "Dispute",
      entityId: id,
      detail: body.status ? `Status -> ${body.status}` : undefined,
    });

    if (body.status !== undefined && body.status !== existing.status && updated.assignedToId) {
      await notify({
        organizationId: user.organizationId,
        userId: updated.assignedToId,
        type: "DISPUTE",
        title: `Dispute status changed: ${body.status}`,
        body: `A dispute assigned to you changed to ${body.status}.`,
        link: `/dashboard/disputes`,
        entityType: "Dispute",
        entityId: id,
      });
    }

    return NextResponse.json(updated);
  } catch (err) {
    return errorResponse(err);
  }
}
