import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { payments, invoices, customers } from "@/db/schema";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { parseStatementRows } from "@/lib/bank-statement";
import { matchTransactions, type MatchCustomer } from "@/lib/bank-match";
import { requireFeature } from "@/lib/subscription";

// Preview is read-only: it parses the rows the browser extracted from the
// statement file, matches them against this org's customers and open bills,
// and hands back proposals. Nothing is written until /confirm.

const MAX_ROWS = 5000;

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);
    await requireFeature(user.organizationId, "BANK_RECONCILIATION");

    const body = (await req.json()) as { rows?: unknown };
    if (!Array.isArray(body.rows)) throw new ValidationError("No statement rows were received.");
    if (body.rows.length > MAX_ROWS) {
      throw new ValidationError(`That statement has more than ${MAX_ROWS} rows. Split it by month and import one at a time.`);
    }

    // Normalize to string[][] — Excel hands back numbers and dates as
    // objects, and the matcher only ever reads text.
    const rows: string[][] = body.rows.map((r) =>
      Array.isArray(r) ? r.map((c) => (c === null || c === undefined ? "" : String(c))) : []
    );

    const parsed = parseStatementRows(rows);

    // Open invoices per customer, oldest first. Outstanding is computed the
    // same way as everywhere else: amount minus allocated payments.
    const invRows = await db
      .select({
        id: invoices.id,
        customerId: invoices.customerId,
        invoiceNumber: invoices.invoiceNumber,
        amount: invoices.amount,
        dueDate: invoices.dueDate,
        status: invoices.status,
        allocated: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = "invoices"."id"), 0)`,
      })
      .from(invoices)
      .where(eq(invoices.organizationId, user.organizationId));

    const custRows = await db
      .select({ id: customers.id, businessName: customers.businessName, code: customers.code })
      .from(customers)
      .where(eq(customers.organizationId, user.organizationId));

    const byCustomer = new Map<string, MatchCustomer["openInvoices"]>();
    const disputedByCustomer = new Map<string, { invoiceNumber: string; outstanding: number }[]>();
    for (const inv of invRows) {
      const outstanding = Math.max(inv.amount - inv.allocated, 0);
      if (outstanding <= 0.01) continue;
      // Cancelled bills are not debts, and disputed ones must be resolved by
      // a human — a bank credit should never quietly close either. Disputed
      // ones are still worth knowing about, so they are kept to one side.
      if (inv.status === "DISPUTED") {
        const d = disputedByCustomer.get(inv.customerId) ?? [];
        d.push({ invoiceNumber: inv.invoiceNumber, outstanding: Math.round(outstanding * 100) / 100 });
        disputedByCustomer.set(inv.customerId, d);
        continue;
      }
      if (inv.status === "CANCELLED") continue;
      const list = byCustomer.get(inv.customerId) ?? [];
      list.push({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        outstanding: Math.round(outstanding * 100) / 100,
        dueDate: inv.dueDate.toISOString().slice(0, 10),
      });
      byCustomer.set(inv.customerId, list);
    }

    const matchCustomers: MatchCustomer[] = custRows.map((c) => ({
      id: c.id,
      businessName: c.businessName,
      customerCode: c.code,
      openInvoices: byCustomer.get(c.id) ?? [],
      disputedInvoices: disputedByCustomer.get(c.id) ?? [],
    }));

    // Every reference already on a payment, so re-uploading an overlapping
    // statement does not book the same receipt twice.
    const refRows = await db
      .select({ id: payments.id, referenceNumber: payments.referenceNumber })
      .from(payments)
      .where(and(eq(payments.organizationId, user.organizationId), isNotNull(payments.referenceNumber)));

    const existingReferences = new Map<string, string>();
    for (const r of refRows) {
      if (r.referenceNumber) existingReferences.set(r.referenceNumber.trim().toUpperCase(), r.id);
    }

    const matched = matchTransactions(parsed.transactions, matchCustomers, existingReferences);

    return NextResponse.json({
      transactions: matched,
      skipped: parsed.skipped,
      debitsIgnored: parsed.debitsIgnored,
      detectedColumns: parsed.detectedColumns,
      customers: custRows.map((c) => ({ id: c.id, businessName: c.businessName, code: c.code })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
