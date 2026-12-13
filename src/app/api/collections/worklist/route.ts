import { NextResponse } from "next/server";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";
import { fetchRiskInputsForOrg, computeRiskScore } from "@/lib/risk-score";
import { requireFeature } from "@/lib/subscription";

const TIER_ORDER: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

// "Who to chase first" — every customer with outstanding money, ranked by
// risk tier then by outstanding amount. Built from the same rule-based risk
// score as the customer list/detail pages (src/lib/risk-score.ts); nothing
// here is a separate or fancier model.
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    await requireFeature(user.organizationId, "COLLECTIONS_WORKLIST");

    const custRows = await db
      .select({
        id: customers.id,
        businessName: customers.businessName,
        contactPerson: customers.contactPerson,
        phone: customers.phone,
        email: customers.email,
        creditLimit: customers.creditLimit,
        totalOutstanding: sql<number>`COALESCE((
          SELECT SUM(i.amount - COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0))
          FROM invoices i WHERE i.customer_id = "customers"."id" AND i.status != 'CANCELLED'
        ), 0)`,
      })
      .from(customers)
      .where(eq(customers.organizationId, user.organizationId));

    const riskInputs = await fetchRiskInputsForOrg(user.organizationId);
    const riskByCustomer = new Map(riskInputs.map((r) => [r.customerId, r]));

    const worklist = custRows
      .map((c) => {
        const input = riskByCustomer.get(c.id);
        const risk = computeRiskScore(
          input ?? {
            customerId: c.id,
            overdueInvoiceCount: 0,
            avgDaysOverdue: 0,
            paidLateCount: 0,
            paidOnTimeCount: 0,
            brokenPromiseCount: 0,
            totalOutstanding: c.totalOutstanding,
            creditLimit: c.creditLimit,
          }
        );
        const creditExposure: "NONE" | "APPROACHING" | "OVER" =
          risk.breakdown.creditUtilization === null
            ? "NONE"
            : risk.breakdown.creditUtilization >= 1
            ? "OVER"
            : risk.breakdown.creditUtilization >= 0.8
            ? "APPROACHING"
            : "NONE";
        return {
          customerId: c.id,
          businessName: c.businessName,
          contactPerson: c.contactPerson,
          phone: c.phone,
          email: c.email,
          totalOutstanding: c.totalOutstanding,
          creditLimit: c.creditLimit,
          creditExposure,
          riskScore: risk.score,
          riskTier: risk.tier,
          breakdown: risk.breakdown,
          factors: risk.factors,
          recommendedAction: recommendAction(risk.breakdown, c.totalOutstanding),
        };
      })
      .filter((w) => w.totalOutstanding > 0.01) // nothing to collect = not a worklist item
      .sort((a, b) => {
        const t = TIER_ORDER[a.riskTier] - TIER_ORDER[b.riskTier];
        if (t !== 0) return t;
        return b.totalOutstanding - a.totalOutstanding;
      });

    return NextResponse.json(worklist);
  } catch (err) {
    return errorResponse(err);
  }
}

function recommendAction(
  breakdown: { paidLateRatio: number; avgDaysOverdue: number; overdueInvoiceCount: number; brokenPromiseCount: number; creditUtilization: number | null },
  outstanding: number
): string {
  if (breakdown.brokenPromiseCount > 0) {
    return `${breakdown.brokenPromiseCount} broken promise-to-pay commitment${breakdown.brokenPromiseCount > 1 ? "s" : ""} — call directly, don't rely on email.`;
  }
  if (breakdown.creditUtilization !== null && breakdown.creditUtilization >= 1) {
    return "Over their credit limit — hold further supply until this clears.";
  }
  if (breakdown.creditUtilization !== null && breakdown.creditUtilization >= 0.8) {
    return `Approaching their credit limit (${Math.round(breakdown.creditUtilization * 100)}% used) — review terms before extending more credit.`;
  }
  if (breakdown.avgDaysOverdue >= 30) {
    return `Overdue ${Math.round(breakdown.avgDaysOverdue)} days on average — escalate past routine reminders.`;
  }
  if (breakdown.overdueInvoiceCount > 0) {
    return "Send a reminder and confirm a payment date.";
  }
  return "Not yet overdue — automated reminders are on track.";
}
