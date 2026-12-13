import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { payments, invoices, customers } from "@/db/schema";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { applyAllocations } from "@/lib/payments";
import { requireFeature } from "@/lib/subscription";

// Booking the receipts the owner approved on the review screen.
//
// Everything here is re-checked server-side. The browser sends ids and
// amounts, but a client that is stale, edited, or simply from another tab
// could name an invoice belonging to someone else or an amount larger than
// the bill — so customer, invoice ownership, outstanding balance and
// duplicate references are all verified again before anything is written.

type IncomingRow = {
  date: string;
  amount: number;
  narration: string;
  reference: string | null;
  customerId: string;
  method?: string;
  allocations: { invoiceId: string; amount: number }[];
};

const METHODS = ["NEFT", "RTGS", "IMPS", "UPI", "CHEQUE", "OTHER"] as const;
type Method = (typeof METHODS)[number];

/** Infer the rail from the narration so the owner does not retype it. */
function inferMethod(narration: string): Method {
  const n = narration.toUpperCase();
  if (n.includes("RTGS")) return "RTGS";
  if (n.includes("IMPS")) return "IMPS";
  if (n.includes("UPI") || n.includes("@")) return "UPI";
  if (n.includes("NEFT")) return "NEFT";
  if (n.includes("CHQ") || n.includes("CHEQUE")) return "CHEQUE";
  return "OTHER";
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);
    await requireFeature(user.organizationId, "BANK_RECONCILIATION");

    const body = (await req.json()) as { rows?: IncomingRow[] };
    const rows = body.rows ?? [];
    if (!rows.length) throw new ValidationError("No rows were selected to import.");
    if (rows.length > 1000) throw new ValidationError("Import at most 1000 receipts at a time.");

    // --- Ownership and balance checks, done once for the whole batch ------

    const customerIds = [...new Set(rows.map((r) => r.customerId).filter(Boolean))];
    if (!customerIds.length) throw new ValidationError("Every receipt needs a customer.");

    const ownedCustomers = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.organizationId, user.organizationId), inArray(customers.id, customerIds)));
    const ownedCustomerIds = new Set(ownedCustomers.map((c) => c.id));

    const invoiceIds = [...new Set(rows.flatMap((r) => r.allocations.map((a) => a.invoiceId)))];
    const invRows = invoiceIds.length
      ? await db
          .select({
            id: invoices.id,
            customerId: invoices.customerId,
            invoiceNumber: invoices.invoiceNumber,
            amount: invoices.amount,
            status: invoices.status,
            allocated: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = "invoices"."id"), 0)`,
          })
          .from(invoices)
          .where(and(eq(invoices.organizationId, user.organizationId), inArray(invoices.id, invoiceIds)))
      : [];
    const invById = new Map(invRows.map((i) => [i.id, i]));

    // Duplicate guard, re-read now rather than trusting the preview: another
    // user may have booked the same receipt while this screen was open.
    const refRows = await db
      .select({ id: payments.id, referenceNumber: payments.referenceNumber })
      .from(payments)
      .where(and(eq(payments.organizationId, user.organizationId), isNotNull(payments.referenceNumber)));
    const seenRefs = new Set(refRows.map((r) => (r.referenceNumber ?? "").trim().toUpperCase()).filter(Boolean));

    // Running total of what this batch itself allocates per invoice, so two
    // receipts in one upload cannot together overpay the same bill.
    const batchAllocated = new Map<string, number>();

    const imported: { reference: string | null; amount: number; customerId: string }[] = [];
    const rejected: { reference: string | null; amount: number; reason: string }[] = [];

    for (const row of rows) {
      const ref = row.reference?.trim() || null;

      if (!ownedCustomerIds.has(row.customerId)) {
        rejected.push({ reference: ref, amount: row.amount, reason: "That customer does not belong to this organization." });
        continue;
      }
      if (!Number.isFinite(row.amount) || row.amount <= 0) {
        rejected.push({ reference: ref, amount: row.amount, reason: "Amount must be a positive number." });
        continue;
      }
      const paymentDate = new Date(`${row.date}T00:00:00.000Z`);
      if (isNaN(paymentDate.getTime())) {
        rejected.push({ reference: ref, amount: row.amount, reason: `Could not read the date "${row.date}".` });
        continue;
      }
      if (ref && seenRefs.has(ref.toUpperCase())) {
        rejected.push({ reference: ref, amount: row.amount, reason: "A payment with this reference is already recorded." });
        continue;
      }

      // Validate allocations before writing anything for this row.
      let allocTotal = 0;
      let bad: string | null = null;
      for (const a of row.allocations) {
        const inv = invById.get(a.invoiceId);
        if (!inv) { bad = "An allocated invoice was not found in this organization."; break; }
        if (inv.customerId !== row.customerId) { bad = `Invoice ${inv.invoiceNumber} belongs to a different customer.`; break; }
        if (inv.status === "CANCELLED" || inv.status === "DISPUTED") { bad = `Invoice ${inv.invoiceNumber} is ${inv.status.toLowerCase()} and cannot be settled here.`; break; }
        if (!Number.isFinite(a.amount) || a.amount <= 0) { bad = `Allocation to ${inv.invoiceNumber} must be positive.`; break; }

        const already = inv.allocated + (batchAllocated.get(a.invoiceId) ?? 0);
        const outstanding = inv.amount - already;
        if (a.amount > outstanding + 0.01) {
          bad = `Allocating ₹${a.amount} to ${inv.invoiceNumber} would overpay it — only ₹${Math.max(outstanding, 0).toFixed(2)} is outstanding.`;
          break;
        }
        allocTotal += a.amount;
      }
      if (bad) { rejected.push({ reference: ref, amount: row.amount, reason: bad }); continue; }

      if (allocTotal > row.amount + 0.01) {
        rejected.push({ reference: ref, amount: row.amount, reason: "Allocations add up to more than the amount received." });
        continue;
      }

      const method: Method = METHODS.includes(row.method as Method) ? (row.method as Method) : inferMethod(row.narration);

      const inserted = await db
        .insert(payments)
        .values({
          organizationId: user.organizationId,
          customerId: row.customerId,
          amount: row.amount,
          paymentDate,
          method,
          referenceNumber: ref,
          notes: row.narration ? `Bank import — ${row.narration}`.slice(0, 500) : "Bank import",
        })
        .returning({ id: payments.id });

      const paymentId = inserted[0].id;
      if (row.allocations.length) {
        await applyAllocations(paymentId, row.allocations);
        for (const a of row.allocations) {
          batchAllocated.set(a.invoiceId, (batchAllocated.get(a.invoiceId) ?? 0) + a.amount);
        }
      }

      if (ref) seenRefs.add(ref.toUpperCase());
      imported.push({ reference: ref, amount: row.amount, customerId: row.customerId });
    }

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "BANK_STATEMENT_IMPORT",
      entityType: "payment",
      detail: `Imported ${imported.length} receipt(s) totalling ₹${imported
        .reduce((s, i) => s + i.amount, 0)
        .toFixed(2)}${rejected.length ? `; ${rejected.length} rejected` : ""}`,
    });

    return NextResponse.json({
      imported: imported.length,
      rejected,
      totalAmount: imported.reduce((s, i) => s + i.amount, 0),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
