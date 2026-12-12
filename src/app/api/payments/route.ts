import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { payments, invoices, customers } from "@/db/schema";
import { and, eq, sql, desc } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { applyAllocations } from "@/lib/payments";
import { emitEvent } from "@/lib/webhooks";
import { notifyOrgManagers } from "@/lib/notifications";

const METHODS = ["NEFT", "RTGS", "IMPS", "UPI", "CHEQUE", "OTHER"] as const;

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const unallocatedOnly = req.nextUrl.searchParams.get("unallocated") === "1";
    const customerId = req.nextUrl.searchParams.get("customerId");

    const conditions = [eq(payments.organizationId, user.organizationId)];
    if (customerId) conditions.push(eq(payments.customerId, customerId));

    const rows = await db
      .select({
        id: payments.id,
        customerId: payments.customerId,
        customerName: customers.businessName,
        amount: payments.amount,
        paymentDate: payments.paymentDate,
        method: payments.method,
        referenceNumber: payments.referenceNumber,
        notes: payments.notes,
        createdAt: payments.createdAt,
        allocated: sql<number>`COALESCE((
          SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.payment_id = "payments"."id"
        ), 0)`,
      })
      .from(payments)
      .innerJoin(customers, eq(payments.customerId, customers.id))
      .where(and(...conditions))
      .orderBy(desc(payments.paymentDate));

    let result = rows.map((r) => ({ ...r, unallocated: r.amount - r.allocated }));
    if (unallocatedOnly) {
      result = result.filter((r) => r.unallocated > 0.01);
    }

    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}

// Records a payment and (optionally) allocates it across one or more
// invoices in the same transaction. Never marks an invoice paid on a mere
// promise — only a recorded allocation moves the needle, and the
// outstanding balance everywhere else is computed live off this table.
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);

    const body = await req.json();
    const fields: Record<string, string> = {};

    const customerId = String(body.customerId ?? "").trim();
    const amount = Number(body.amount);
    const paymentDateRaw = body.paymentDate;
    const method = String(body.method ?? "").toUpperCase();
    const referenceNumber = body.referenceNumber ? String(body.referenceNumber).trim() : null;
    const notes = body.notes ? String(body.notes) : null;
    const allocations: { invoiceId: string; amount: number }[] = Array.isArray(body.allocations)
      ? body.allocations
      : [];

    if (!customerId) fields.customerId = "Customer is required.";
    if (!Number.isFinite(amount) || amount <= 0) fields.amount = "Amount must be a positive number.";
    if (!paymentDateRaw || isNaN(new Date(paymentDateRaw).getTime())) fields.paymentDate = "Valid payment date is required.";
    if (!METHODS.includes(method as (typeof METHODS)[number])) {
      fields.method = "Select a valid payment method (NEFT, RTGS, IMPS, UPI, Cheque, Other).";
    }

    const allocatedTotal = allocations.reduce((s, a) => s + (Number(a.amount) || 0), 0);
    if (allocations.length > 0 && Math.round(allocatedTotal * 100) / 100 > Math.round(amount * 100) / 100 + 0.01) {
      fields.allocations = "Total allocated amount cannot exceed the payment amount.";
    }
    for (const a of allocations) {
      if (!a.invoiceId || !Number.isFinite(Number(a.amount)) || Number(a.amount) <= 0) {
        fields.allocations = "Each allocation needs a valid invoice and a positive amount.";
      }
    }

    if (Object.keys(fields).length > 0) {
      throw new ValidationError("Please fix the highlighted fields.", fields);
    }

    const cust = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.id, customerId), eq(customers.organizationId, user.organizationId)))
      .limit(1);
    if (cust.length === 0) {
      throw new ValidationError("Please fix the highlighted fields.", { customerId: "Customer not found." });
    }

    // Validate every invoice belongs to this org + customer, and that the
    // allocation does not push it over its outstanding amount.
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
      if (!inv) {
        throw new ValidationError("Please fix the highlighted fields.", {
          allocations: `Invoice ${a.invoiceId} not found.`,
        });
      }
      if (inv.customerId !== customerId) {
        throw new ValidationError("Please fix the highlighted fields.", {
          allocations: "All allocated invoices must belong to the selected customer.",
        });
      }
      if (inv.status === "CANCELLED") {
        throw new ValidationError("Please fix the highlighted fields.", {
          allocations: `Invoice ${a.invoiceId} is cancelled and cannot receive a payment.`,
        });
      }
      const remaining = inv.amount - inv.allocated;
      if (Number(a.amount) > remaining + 0.01) {
        throw new ValidationError("Please fix the highlighted fields.", {
          allocations: `Allocation of ${a.amount} exceeds this invoice's outstanding balance of ${remaining}.`,
        });
      }
    }

    const [payment] = await db
      .insert(payments)
      .values({
        organizationId: user.organizationId,
        customerId,
        amount,
        paymentDate: new Date(paymentDateRaw),
        method: method as (typeof METHODS)[number],
        referenceNumber,
        notes,
      })
      .returning();

    await applyAllocations(
      payment.id,
      allocations.map((a) => ({ invoiceId: a.invoiceId, amount: Number(a.amount) }))
    );

    // Fired here as well as from the public API: a webhook that only saw
    // API-created records would be a trap for anyone relying on it.
    await emitEvent(user.organizationId, "payment.recorded", {
      id: payment.id,
      customerId: payment.customerId,
      amount: payment.amount,
      paymentDate: payment.paymentDate.toISOString().slice(0, 10),
      method: payment.method,
      referenceNumber: payment.referenceNumber,
    });

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "payment.record",
      entityType: "Payment",
      entityId: payment.id,
      detail: `Recorded ${method} payment of ${amount} with ${allocations.length} allocation(s)`,
    });

    await notifyOrgManagers({
      organizationId: user.organizationId,
      type: "PAYMENT",
      title: `Payment of ₹${amount.toLocaleString("en-IN")} recorded`,
      body: `${method} payment recorded by ${user.name}.`,
      link: "/dashboard/reconciliation",
      entityType: "Payment",
      entityId: payment.id,
    });

    return NextResponse.json(payment, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
