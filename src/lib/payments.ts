import { db } from "@/db";
import { invoices, paymentAllocations } from "@/db/schema";
import { eq, sql } from "drizzle-orm";

/**
 * Inserts allocation rows for a payment and flips each affected invoice's
 * status once it's fully covered. Disputed/Cancelled invoices are left
 * alone — a dispute must be resolved explicitly, never silently cleared by
 * a payment (spec section 5 & 8).
 */
export async function applyAllocations(
  paymentId: string,
  allocations: { invoiceId: string; amount: number }[]
): Promise<void> {
  if (allocations.length === 0) return;

  await db.insert(paymentAllocations).values(
    allocations.map((a) => ({ paymentId, invoiceId: a.invoiceId, amount: a.amount }))
  );

  for (const a of allocations) {
    const invRows = await db
      .select({
        id: invoices.id,
        amount: invoices.amount,
        status: invoices.status,
        allocated: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = "invoices"."id"), 0)`,
      })
      .from(invoices)
      .where(eq(invoices.id, a.invoiceId))
      .limit(1);
    const inv = invRows[0];
    if (inv && inv.status !== "DISPUTED" && inv.status !== "CANCELLED") {
      const fullyPaid = inv.allocated >= inv.amount - 0.01;
      await db
        .update(invoices)
        .set({ status: fullyPaid ? "PAID" : "PARTIALLY_PAID", updatedAt: new Date() })
        .where(eq(invoices.id, a.invoiceId));
    }
  }
}
