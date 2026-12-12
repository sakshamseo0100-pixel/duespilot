import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { invoices, customers } from "@/db/schema";
import { and, eq, sql, desc, asc } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { listFieldDefs, saveValues, missingRequired, loadValuesFor } from "@/lib/custom-fields";
import { emitEvent } from "@/lib/webhooks";
import { computeEffectiveStatus, outstandingOf, type EffectiveStatus } from "@/lib/invoices";
import { assertWithinLimit } from "@/lib/subscription";

// Aggregated-allocation subquery, reused by list + detail + reports so the
// "outstanding = amount - allocated payments" rule is computed in exactly
// one place.
// NOTE: use a literal "invoices"."id" rather than interpolating
// ${invoices.id} here — Drizzle only table-qualifies a column reference
// inside sql`` when the outer query joins more than one table, and a bare
// "id" would otherwise collide with payment_allocations' own id column in
// this correlated subquery (silently zeroing every allocation sum).
const allocatedSubquery = sql<number>`COALESCE((
  SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = "invoices"."id"
), 0)`;

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const sp = req.nextUrl.searchParams;
    const search = sp.get("search")?.trim() ?? "";
    const customerId = sp.get("customerId") ?? "";
    const statusFilter = sp.get("status") ?? ""; // effective status, client-filtered below
    const overdueOnly = sp.get("overdue") === "1";
    const dueBefore = sp.get("dueBefore");
    const dueAfter = sp.get("dueAfter");
    const sortBy = sp.get("sortBy") ?? "dueDate"; // dueDate | amount | invoiceDate
    const sortDir = sp.get("sortDir") === "asc" ? asc : desc;

    const conditions = [eq(invoices.organizationId, user.organizationId)];
    if (customerId) conditions.push(eq(invoices.customerId, customerId));
    if (search) {
      conditions.push(
        sql`(${invoices.invoiceNumber} ILIKE ${"%" + search + "%"} OR ${customers.businessName} ILIKE ${"%" + search + "%"})`
      );
    }
    if (dueBefore) conditions.push(sql`${invoices.dueDate} <= ${new Date(dueBefore)}`);
    if (dueAfter) conditions.push(sql`${invoices.dueDate} >= ${new Date(dueAfter)}`);

    const sortColumn =
      sortBy === "amount" ? invoices.amount : sortBy === "invoiceDate" ? invoices.invoiceDate : invoices.dueDate;

    const rows = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        customerId: invoices.customerId,
        customerName: customers.businessName,
        invoiceDate: invoices.invoiceDate,
        dueDate: invoices.dueDate,
        amount: invoices.amount,
        manualStatus: invoices.status,
        notes: invoices.notes,
        createdAt: invoices.createdAt,
        updatedAt: invoices.updatedAt,
        allocated: allocatedSubquery,
        attachmentCount: sql<number>`COALESCE((
          SELECT COUNT(*) FROM invoice_attachments ia WHERE ia.invoice_id = "invoices"."id"
        ), 0)`,
      })
      .from(invoices)
      .innerJoin(customers, eq(invoices.customerId, customers.id))
      .where(and(...conditions))
      .orderBy(sortDir(sortColumn));

    let result = rows.map((r) => {
      const effectiveStatus = computeEffectiveStatus({
        amount: r.amount,
        allocated: r.allocated,
        dueDate: r.dueDate,
        manualStatus: r.manualStatus as EffectiveStatus,
      });
      return {
        ...r,
        allocated: r.allocated,
        outstanding: outstandingOf(r.amount, r.allocated),
        status: effectiveStatus,
      };
    });

    if (statusFilter) {
      result = result.filter((r) => r.status === statusFilter);
    }
    if (overdueOnly) {
      result = result.filter((r) => r.status === "OVERDUE");
    }

    const listDefs = await listFieldDefs(user.organizationId, "INVOICE");
    if (!listDefs.length) return NextResponse.json(result);
    const values = await loadValuesFor(user.organizationId, result.map((r) => r.id), listDefs);
    return NextResponse.json(result.map((r) => ({ ...r, customFields: values.get(r.id) ?? {} })));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);
    await assertWithinLimit(user.organizationId, "invoices");

    const body = await req.json();
    const fields: Record<string, string> = {};

    const invoiceNumber = String(body.invoiceNumber ?? "").trim();
    const customerId = String(body.customerId ?? "").trim();
    const invoiceDateRaw = body.invoiceDate;
    const dueDateRaw = body.dueDate;
    const amount = Number(body.amount);
    const notes = body.notes ? String(body.notes) : null;

    if (!invoiceNumber) fields.invoiceNumber = "Invoice number is required.";
    if (!customerId) fields.customerId = "Customer is required.";
    if (!invoiceDateRaw) fields.invoiceDate = "Invoice date is required.";
    if (!dueDateRaw) fields.dueDate = "Due date is required.";
    if (!Number.isFinite(amount) || amount <= 0) fields.amount = "Amount must be a positive number.";

    const invoiceDate = invoiceDateRaw ? new Date(invoiceDateRaw) : null;
    const dueDate = dueDateRaw ? new Date(dueDateRaw) : null;
    if (invoiceDate && isNaN(invoiceDate.getTime())) fields.invoiceDate = "Invalid invoice date.";
    if (dueDate && isNaN(dueDate.getTime())) fields.dueDate = "Invalid due date.";
    if (invoiceDate && dueDate && dueDate.getTime() < invoiceDate.getTime()) {
      fields.dueDate = "Due date cannot be before the invoice date.";
    }

    if (Object.keys(fields).length > 0) {
      throw new ValidationError("Please fix the highlighted fields.", fields);
    }

    // Customer must belong to the same org.
    const cust = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.id, customerId), eq(customers.organizationId, user.organizationId)))
      .limit(1);
    if (cust.length === 0) {
      throw new ValidationError("Please fix the highlighted fields.", {
        customerId: "Customer not found in your organization.",
      });
    }

    // Duplicate detection: same org + customer + invoice number (spec section 4/3).
    const dup = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(
        and(
          eq(invoices.organizationId, user.organizationId),
          eq(invoices.customerId, customerId),
          eq(invoices.invoiceNumber, invoiceNumber)
        )
      )
      .limit(1);
    if (dup.length > 0) {
      throw new ValidationError("Please fix the highlighted fields.", {
        invoiceNumber: "An invoice with this number already exists for this customer.",
      });
    }

    const [created] = await db
      .insert(invoices)
      .values({
        organizationId: user.organizationId,
        customerId,
        invoiceNumber,
        invoiceDate: invoiceDate!,
        dueDate: dueDate!,
        amount,
        notes,
        status: dueDate!.getTime() < Date.now() ? "OVERDUE" : "UNPAID",
      })
      .returning();

    const defs = await listFieldDefs(user.organizationId, "INVOICE");
    if (defs.length) {
      const incoming = (body.customFields ?? {}) as Record<string, unknown>;
      const missing = missingRequired(defs, incoming);
      if (Object.keys(missing).length) {
        await db.delete(invoices).where(eq(invoices.id, created.id));
        throw new ValidationError("Please fix the highlighted fields.", missing);
      }
      const saved = await saveValues(user.organizationId, created.id, defs, incoming);
      if (!saved.ok) {
        await db.delete(invoices).where(eq(invoices.id, created.id));
        throw new ValidationError("Please fix the highlighted fields.", saved.errors);
      }
    }

    await emitEvent(user.organizationId, "invoice.created", { id: created.id, invoiceNumber: created.invoiceNumber, customerId: created.customerId, amount: created.amount, dueDate: created.dueDate.toISOString().slice(0, 10) });

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "invoice.create",
      entityType: "Invoice",
      entityId: created.id,
      detail: `Created invoice ${invoiceNumber} for ${amount}`,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
