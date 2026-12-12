import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { invoices, customers } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { authenticateApiRequest, apiError, parsePaging } from "@/lib/api-auth";
import { ValidationError } from "@/lib/api-helpers";
import { assertWithinLimit } from "@/lib/subscription";
import { computeEffectiveStatus, outstandingOf, type EffectiveStatus } from "@/lib/invoices";
import { listFieldDefs, saveValues, loadValuesFor, missingRequired } from "@/lib/custom-fields";
import { emitEvent } from "@/lib/webhooks";

const allocated = sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = "invoices"."id"), 0)`;

export async function GET(req: NextRequest) {
  try {
    const caller = await authenticateApiRequest(req, "READ");
    const { limit, offset } = parsePaging(req);
    const customerId = req.nextUrl.searchParams.get("customerId");

    const where = customerId
      ? and(eq(invoices.organizationId, caller.organizationId), eq(invoices.customerId, customerId))
      : eq(invoices.organizationId, caller.organizationId);

    const rows = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        customerId: invoices.customerId,
        customerName: customers.businessName,
        amount: invoices.amount,
        invoiceDate: invoices.invoiceDate,
        dueDate: invoices.dueDate,
        manualStatus: invoices.status,
        notes: invoices.notes,
        createdAt: invoices.createdAt,
        allocated,
      })
      .from(invoices)
      .innerJoin(customers, eq(invoices.customerId, customers.id))
      .where(where)
      .orderBy(invoices.dueDate)
      .limit(limit)
      .offset(offset);

    const [{ total }] = await db
      .select({ total: sql<number>`count(*)` })
      .from(invoices)
      .where(where);

    const defs = await listFieldDefs(caller.organizationId, "INVOICE");
    const values = defs.length
      ? await loadValuesFor(caller.organizationId, rows.map((r) => r.id), defs)
      : new Map();

    const data = rows.map((r) => ({
      id: r.id,
      invoiceNumber: r.invoiceNumber,
      customerId: r.customerId,
      customerName: r.customerName,
      amount: r.amount,
      amountPaid: r.allocated,
      outstanding: outstandingOf(r.amount, r.allocated),
      invoiceDate: r.invoiceDate.toISOString().slice(0, 10),
      dueDate: r.dueDate.toISOString().slice(0, 10),
      status: computeEffectiveStatus({
        amount: r.amount,
        allocated: r.allocated,
        dueDate: r.dueDate,
        manualStatus: r.manualStatus as EffectiveStatus,
      }),
      notes: r.notes,
      customFields: values.get(r.id) ?? {},
      createdAt: r.createdAt.toISOString(),
    }));

    return NextResponse.json({ data, pagination: { limit, offset, total: Number(total) } });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const caller = await authenticateApiRequest(req, "READ_WRITE");
    const body = await req.json();

    const invoiceNumber = String(body.invoiceNumber ?? "").trim();
    if (!invoiceNumber) throw new ValidationError("invoiceNumber is required.", { invoiceNumber: "Required" });

    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new ValidationError("amount must be a positive number.", { amount: "Invalid" });
    }

    // Accept either our customer id or the integration's own reference, so
    // a system that has never seen our ids can still post invoices.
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
      if (!customerId) {
        throw new ValidationError(
          `No customer with externalId "${body.customerExternalId}". Create the customer first.`,
          { customerExternalId: "Not found" }
        );
      }
    }
    if (!customerId) {
      throw new ValidationError("Provide customerId or customerExternalId.", { customerId: "Required" });
    }

    const [owned] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.id, customerId), eq(customers.organizationId, caller.organizationId)))
      .limit(1);
    if (!owned) throw new ValidationError("That customer does not exist.", { customerId: "Not found" });

    // Re-sending the same invoice number is a retry, not a new bill.
    const [dupe] = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(
        and(eq(invoices.organizationId, caller.organizationId), eq(invoices.invoiceNumber, invoiceNumber))
      )
      .limit(1);
    if (dupe) {
      return NextResponse.json(
        { data: { id: dupe.id, created: false }, message: "An invoice with that number already exists." },
        { status: 200 }
      );
    }

    const invoiceDate = parseDate(body.invoiceDate) ?? new Date();
    const dueDate = parseDate(body.dueDate);
    if (!dueDate) throw new ValidationError("dueDate is required (YYYY-MM-DD).", { dueDate: "Required" });

    await assertWithinLimit(caller.organizationId, "invoices");

    const [created] = await db
      .insert(invoices)
      .values({
        organizationId: caller.organizationId,
        customerId,
        invoiceNumber,
        amount,
        invoiceDate,
        dueDate,
        notes: body.notes ? String(body.notes) : null,
        status: dueDate.getTime() < Date.now() ? "OVERDUE" : "UNPAID",
      })
      .returning();

    const defs = await listFieldDefs(caller.organizationId, "INVOICE");
    if (defs.length) {
      const incoming = (body.customFields ?? {}) as Record<string, unknown>;
      const missing = missingRequired(defs, incoming);
      if (Object.keys(missing).length) {
        await db.delete(invoices).where(eq(invoices.id, created.id));
        throw new ValidationError("Required custom fields are missing.", missing);
      }
      const saved = await saveValues(caller.organizationId, created.id, defs, incoming);
      if (!saved.ok) {
        await db.delete(invoices).where(eq(invoices.id, created.id));
        throw new ValidationError("A custom field value was rejected.", saved.errors);
      }
    }

    await emitEvent(caller.organizationId, "invoice.created", {
      id: created.id,
      invoiceNumber: created.invoiceNumber,
      customerId,
      amount: created.amount,
      dueDate: created.dueDate.toISOString().slice(0, 10),
    });

    return NextResponse.json({ data: { id: created.id, invoiceNumber, created: true } }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}

/** YYYY-MM-DD, read as UTC so a date never shifts by a day. */
function parseDate(v: unknown): Date | null {
  if (!v) return null;
  const s = String(v).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return isNaN(d.getTime()) ? null : d;
}
