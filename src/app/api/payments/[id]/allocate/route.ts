import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { payments, invoices } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { applyAllocations } from "@/lib/payments";

// Allocates more of an already-recorded (partially or fully unallocated)
// payment to one or more invoices. This is how an "unallocated payments"
// bucket gets matched up later, per spec section 5.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);
    const { id } = await params;

    const payRows = await db
      .select({
        id: payments.id,
        customerId: payments.customerId,
        amount: payments.amount,
        allocated: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.payment_id = "payments"."id"), 0)`,
      })
      .from(payments)
      .where(and(eq(payments.id, id), eq(payments.organizationId, user.organizationId)))
      .limit(1);
    const payment = payRows[0];
    if (!payment) return NextResponse.json({ error: "Payment not found" }, { status: 404 });

    const body = await req.json();
    const allocations: { invoiceId: string; amount: number }[] = Array.isArray(body.allocations) ? body.allocations : [];
    if (allocations.length === 0) {
      throw new ValidationError("At least one allocation is required.");
    }

    const unallocated = payment.amount - payment.allocated;
    const requestedTotal = allocations.reduce((s, a) => s + (Number(a.amount) || 0), 0);
    if (requestedTotal > unallocated + 0.01) {
      throw new ValidationError("Please fix the highlighted fields.", {
        allocations: `Total allocation (${requestedTotal}) exceeds this payment's unallocated balance (${unallocated}).`,
      });
    }

    for (const a of allocations) {
      const invRows = await db
        .select({
          id: invoices.id,
          amount: invoices.amount,
          customerId: invoices.customerId,
          status: invoices.status,
          allocated: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = "invoices"."id"), 0)`,
        })
        .from(invoices)
        .where(and(eq(invoices.id, a.invoiceId), eq(invoices.organizationId, user.organizationId)))
        .limit(1);
      const inv = invRows[0];
      if (!inv || inv.customerId !== payment.customerId) {
        throw new ValidationError("Please fix the highlighted fields.", {
          allocations: "Invoice must belong to the same customer as this payment.",
        });
      }
      if (inv.status === "CANCELLED") {
        throw new ValidationError("Please fix the highlighted fields.", {
          allocations: "This invoice is cancelled.",
        });
      }
      if (Number(a.amount) > inv.amount - inv.allocated + 0.01) {
        throw new ValidationError("Please fix the highlighted fields.", {
          allocations: "Allocation exceeds this invoice's outstanding balance.",
        });
      }
    }

    await applyAllocations(payment.id, allocations.map((a) => ({ invoiceId: a.invoiceId, amount: Number(a.amount) })));

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "payment.allocate",
      entityType: "Payment",
      entityId: payment.id,
      detail: `Allocated ${requestedTotal} across ${allocations.length} invoice(s)`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
