import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { payments, invoices, customers } from "@/db/schema";
import { and, eq, sql, isNotNull } from "drizzle-orm";
import { authenticateApiRequest, apiError, parsePaging } from "@/lib/api-auth";
import { ValidationError } from "@/lib/api-helpers";
import { applyAllocations } from "@/lib/payments";
import { emitEvent } from "@/lib/webhooks";

const METHODS = ["NEFT", "RTGS", "IMPS", "UPI", "CHEQUE", "OTHER"] as const;
type Method = (typeof METHODS)[number];

export async function GET(req: NextRequest) {
  try {
    const caller = await authenticateApiRequest(req, "READ");
    const { limit, offset } = parsePaging(req);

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
        allocatedTotal: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.payment_id = "payments"."id"), 0)`,
      })
      .from(payments)
      .innerJoin(customers, eq(payments.customerId, customers.id))
      .where(eq(payments.organizationId, caller.organizationId))
      .orderBy(payments.paymentDate)
      .limit(limit)
      .offset(offset);

    const [{ total }] = await db
      .select({ total: sql<number>`count(*)` })
      .from(payments)
      .where(eq(payments.organizationId, caller.organizationId));

    return NextResponse.json({
      data: rows.map((r) => ({
        id: r.id,
        customerId: r.customerId,
        customerName: r.customerName,
        amount: r.amount,
        allocated: r.allocatedTotal,
        unallocated: Math.round((r.amount - r.allocatedTotal) * 100) / 100,
        paymentDate: r.paymentDate.toISOString().slice(0, 10),
        method: r.method,
        referenceNumber: r.referenceNumber,
        notes: r.notes,
        createdAt: r.createdAt.toISOString(),
      })),
      pagination: { limit, offset, total: Number(total) },
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const caller = await authenticateApiRequest(req, "READ_WRITE");
    const body = await req.json();

    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new ValidationError("amount must be a positive number.", { amount: "Invalid" });
    }

    let customerId = body.customerId ? String(body.customerId) : null;
    if (!customerId && body.customerExternalId) {
      const [c] = await db
        .select({ id: customers.id })
        .from(customers)
        .where(
          and(eq(customers.organizationId, caller.organizationId), eq(customers.code, String(body.customerExternalId)))
        )
        .limit(1);
      customerId = c?.id ?? null;
    }
    if (!customerId) throw new ValidationError("Provide customerId or customerExternalId.", { customerId: "Required" });

    const [owned] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.id, customerId), eq(customers.organizationId, caller.organizationId)))
      .limit(1);
    if (!owned) throw new ValidationError("That customer does not exist.", { customerId: "Not found" });

    // A bank reference is the natural idempotency key for a receipt, and a
    // retried sync must not book the same money twice.
    const reference = body.referenceNumber ? String(body.referenceNumber).trim() : null;
    if (reference) {
      const [dupe] = await db
        .select({ id: payments.id })
        .from(payments)
        .where(
          and(
            eq(payments.organizationId, caller.organizationId),
            isNotNull(payments.referenceNumber),
            eq(payments.referenceNumber, reference)
          )
        )
        .limit(1);
      if (dupe) {
        return NextResponse.json(
          { data: { id: dupe.id, created: false }, message: "A payment with that referenceNumber is already recorded." },
          { status: 200 }
        );
      }
    }

    const paymentDate = parseDate(body.paymentDate) ?? new Date();
    const method: Method = METHODS.includes(body.method) ? body.method : "OTHER";

    // Allocations: either explicit, or oldest-first against open bills.
    type Alloc = { invoiceId: string; amount: number };
    let allocations: Alloc[] = [];

    if (Array.isArray(body.allocations) && body.allocations.length) {
      const owned = await db
        .select({
          id: invoices.id,
          customerId: invoices.customerId,
          invoiceNumber: invoices.invoiceNumber,
          amount: invoices.amount,
          status: invoices.status,
          allocated: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = "invoices"."id"), 0)`,
        })
        .from(invoices)
        .where(eq(invoices.organizationId, caller.organizationId));
      const byId = new Map(owned.map((i) => [i.id, i]));

      for (const a of body.allocations as Alloc[]) {
        const inv = byId.get(String(a.invoiceId));
        if (!inv) throw new ValidationError(`Invoice ${a.invoiceId} does not exist.`);
        if (inv.customerId !== customerId) {
          throw new ValidationError(`Invoice ${inv.invoiceNumber} belongs to a different customer.`);
        }
        if (inv.status === "CANCELLED" || inv.status === "DISPUTED") {
          throw new ValidationError(`Invoice ${inv.invoiceNumber} is ${inv.status.toLowerCase()} and cannot be settled here.`);
        }
        const outstanding = inv.amount - inv.allocated;
        if (Number(a.amount) > outstanding + 0.01) {
          throw new ValidationError(
            `Allocating ${a.amount} to ${inv.invoiceNumber} would overpay it — ${Math.max(outstanding, 0).toFixed(2)} is outstanding.`
          );
        }
        allocations.push({ invoiceId: inv.id, amount: Number(a.amount) });
      }
      const sum = allocations.reduce((s, a) => s + a.amount, 0);
      if (sum > amount + 0.01) throw new ValidationError("Allocations exceed the payment amount.");
    } else if (body.autoAllocate !== false) {
      const open = await db
        .select({
          id: invoices.id,
          amount: invoices.amount,
          dueDate: invoices.dueDate,
          status: invoices.status,
          allocated: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = "invoices"."id"), 0)`,
        })
        .from(invoices)
        .where(and(eq(invoices.organizationId, caller.organizationId), eq(invoices.customerId, customerId)));

      let remaining = amount;
      allocations = open
        .filter((i) => i.status !== "CANCELLED" && i.status !== "DISPUTED" && i.amount - i.allocated > 0.01)
        .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())
        .flatMap((i) => {
          if (remaining <= 0.01) return [];
          const take = Math.min(remaining, i.amount - i.allocated);
          remaining -= take;
          return [{ invoiceId: i.id, amount: Math.round(take * 100) / 100 }];
        });
    }

    const [created] = await db
      .insert(payments)
      .values({
        organizationId: caller.organizationId,
        customerId,
        amount,
        paymentDate,
        method,
        referenceNumber: reference,
        notes: body.notes ? String(body.notes) : "Recorded via API",
      })
      .returning();

    if (allocations.length) await applyAllocations(created.id, allocations);

    await emitEvent(caller.organizationId, "payment.recorded", {
      id: created.id,
      customerId,
      amount,
      paymentDate: paymentDate.toISOString().slice(0, 10),
      method,
      referenceNumber: reference,
      allocations,
    });

    // Anything this payment closed is worth announcing separately: that is
    // the event most receiving systems actually care about.
    for (const a of allocations) {
      const [inv] = await db
        .select({
          id: invoices.id,
          invoiceNumber: invoices.invoiceNumber,
          amount: invoices.amount,
          allocated: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = "invoices"."id"), 0)`,
        })
        .from(invoices)
        .where(eq(invoices.id, a.invoiceId))
        .limit(1);
      if (inv && inv.allocated >= inv.amount - 0.01) {
        await emitEvent(caller.organizationId, "invoice.paid", {
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          amount: inv.amount,
          customerId,
        });
      }
    }

    return NextResponse.json(
      { data: { id: created.id, created: true, allocations } },
      { status: 201 }
    );
  } catch (err) {
    return apiError(err);
  }
}

function parseDate(v: unknown): Date | null {
  if (!v) return null;
  const s = String(v).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return isNaN(d.getTime()) ? null : d;
}
