import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customers, invoices, organizations } from "@/db/schema";
import { and, eq, desc, sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";
import { requireFeature } from "@/lib/subscription";
import { computeEffectiveStatus, outstandingOf } from "@/lib/invoices";

// Growth-plan "legal notice generator" — returns everything the print page
// needs (org name, customer, and the customer's currently-overdue invoices)
// so the client can render a formal demand letter. Nothing here is stored;
// the letter is generated on the fly and printed/saved as a PDF by the
// browser, so no new table or migration was needed for this feature.
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    await requireFeature(user.organizationId, "LEGAL_NOTICE");

    const { id } = await params;

    const custRows = await db
      .select()
      .from(customers)
      .where(and(eq(customers.id, id), eq(customers.organizationId, user.organizationId)))
      .limit(1);
    const customer = custRows[0];
    if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

    const orgRows = await db
      .select({ name: organizations.name })
      .from(organizations)
      .where(eq(organizations.id, user.organizationId))
      .limit(1);

    // Recompute allocated-so-far from payment_allocations the same way the
    // customer detail route does, to stay consistent with the rest of the
    // app's "never hardcode a balance" rule.
    const withAllocated = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        invoiceDate: invoices.invoiceDate,
        dueDate: invoices.dueDate,
        amount: invoices.amount,
        manualStatus: invoices.status,
        allocated: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = "invoices"."id"), 0)`,
      })
      .from(invoices)
      .where(eq(invoices.customerId, id))
      .orderBy(desc(invoices.dueDate));

    const now = new Date();
    const overdue = withAllocated
      .map((inv) => {
        const amount = Number(inv.amount);
        const allocated = Number(inv.allocated);
        const status = computeEffectiveStatus({
          amount,
          allocated,
          dueDate: new Date(inv.dueDate),
          manualStatus: inv.manualStatus as ReturnType<typeof computeEffectiveStatus>,
          now,
        });
        const outstanding = outstandingOf(amount, allocated);
        const daysOverdue = Math.max(
          0,
          Math.floor((now.getTime() - new Date(inv.dueDate).getTime()) / 86400000)
        );
        return { ...inv, amount, allocated, outstanding, status, daysOverdue };
      })
      .filter((inv) => inv.status === "OVERDUE" && inv.outstanding > 0);

    const totalOutstanding = Math.round(overdue.reduce((s, inv) => s + inv.outstanding, 0) * 100) / 100;
    const maxDaysOverdue = overdue.reduce((m, inv) => Math.max(m, inv.daysOverdue), 0);

    return NextResponse.json({
      organizationName: orgRows[0]?.name ?? "",
      customer: {
        id: customer.id,
        businessName: customer.businessName,
        contactPerson: customer.contactPerson,
        address: customer.billingAddress ?? null,
        gstin: customer.gstin ?? null,
      },
      invoices: overdue.map((inv) => ({
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate,
        dueDate: inv.dueDate,
        amount: inv.amount,
        outstanding: inv.outstanding,
        daysOverdue: inv.daysOverdue,
      })),
      totalOutstanding,
      maxDaysOverdue,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
