// Expected-collection / cash-flow forecast — a rule-based probability
// weighting over real outstanding invoices, each customer's own payment
// history (src/lib/payment-behaviour.ts) and open promise-to-pay
// commitments. Like risk-score.ts, this is explainable arithmetic, not a
// trained model: every number in the result traces back to a real row.

import { db } from "@/db";
import { sql } from "drizzle-orm";
import { fetchRiskInputsForOrg, computeRiskScore } from "@/lib/risk-score";

export type ForecastResult = {
  totalOutstanding: number;
  dueWithin7Days: number;
  dueWithin30Days: number;
  delayedExposure: number; // overdue > 30 days
  highRiskReceivables: number; // outstanding held by HIGH-tier customers
  expected7Days: { bestCase: number; conservative: number };
  expected30Days: { bestCase: number; conservative: number };
};

// Default collection probability when a customer has no payment history yet,
// by risk tier — the same tiers already shown everywhere else in the app.
const DEFAULT_PROBABILITY: Record<"LOW" | "MEDIUM" | "HIGH", number> = {
  LOW: 0.8,
  MEDIUM: 0.5,
  HIGH: 0.2,
};

export async function getCashFlowForecast(organizationId: string): Promise<ForecastResult> {
  const rows = await db.execute<{
    customer_id: string;
    outstanding: string;
    due_within_7: string;
    due_within_30: string;
    overdue_30_plus: string;
    has_open_promise: boolean;
    on_time_rate: string | null;
  }>(sql`
    SELECT
      c.id AS customer_id,
      COALESCE((
        SELECT SUM(i.amount - COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0))
        FROM invoices i WHERE i.customer_id = c.id AND i.status != 'CANCELLED'
      ), 0) AS outstanding,
      COALESCE((
        SELECT SUM(i.amount - COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0))
        FROM invoices i WHERE i.customer_id = c.id AND i.status NOT IN ('CANCELLED','PAID')
          AND i.due_date <= NOW() + INTERVAL '7 days'
      ), 0) AS due_within_7,
      COALESCE((
        SELECT SUM(i.amount - COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0))
        FROM invoices i WHERE i.customer_id = c.id AND i.status NOT IN ('CANCELLED','PAID')
          AND i.due_date <= NOW() + INTERVAL '30 days'
      ), 0) AS due_within_30,
      COALESCE((
        SELECT SUM(i.amount - COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0))
        FROM invoices i WHERE i.customer_id = c.id AND i.status NOT IN ('CANCELLED','PAID')
          AND i.due_date < NOW() - INTERVAL '30 days'
      ), 0) AS overdue_30_plus,
      EXISTS (
        SELECT 1 FROM follow_ups f
        WHERE f.customer_id = c.id AND f.promise_to_pay_date IS NOT NULL
          AND f.promise_to_pay_date <= NOW() + INTERVAL '30 days'
          AND f.status NOT IN ('RESOLVED')
      ) AS has_open_promise,
      (
        SELECT
          CASE WHEN COUNT(*) = 0 THEN NULL
          ELSE 100.0 * SUM(CASE WHEN (
            SELECT MAX(p.payment_date) FROM payments p
            JOIN payment_allocations pa ON pa.payment_id = p.id
            WHERE pa.invoice_id = i.id
          ) <= i.due_date THEN 1 ELSE 0 END) / COUNT(*) END
        FROM invoices i WHERE i.customer_id = c.id AND i.status = 'PAID'
      ) AS on_time_rate
    FROM customers c
    WHERE c.organization_id = ${organizationId}
  `);

  const riskInputs = await fetchRiskInputsForOrg(organizationId);
  const riskByCustomer = new Map(riskInputs.map((r) => [r.customerId, r]));

  let totalOutstanding = 0;
  let dueWithin7Days = 0;
  let dueWithin30Days = 0;
  let delayedExposure = 0;
  let highRiskReceivables = 0;
  let expected7Conservative = 0;
  let expected30Conservative = 0;

  for (const r of rows) {
    const outstanding = Number(r.outstanding);
    const due7 = Number(r.due_within_7);
    const due30 = Number(r.due_within_30);
    const overdue30plus = Number(r.overdue_30_plus);

    totalOutstanding += outstanding;
    dueWithin7Days += due7;
    dueWithin30Days += due30;
    delayedExposure += overdue30plus;

    const input = riskByCustomer.get(r.customer_id);
    const risk = computeRiskScore(
      input ?? {
        customerId: r.customer_id,
        overdueInvoiceCount: 0,
        avgDaysOverdue: 0,
        paidLateCount: 0,
        paidOnTimeCount: 0,
        brokenPromiseCount: 0,
        totalOutstanding: outstanding,
        creditLimit: null,
      }
    );
    if (risk.tier === "HIGH") highRiskReceivables += outstanding;

    // Collection probability: an open promise due in the window is treated
    // as a strong positive signal; otherwise fall back to this customer's
    // own historical on-time rate, or the risk tier's default if there's no
    // history yet.
    const historicalRate = r.on_time_rate != null ? Number(r.on_time_rate) / 100 : null;
    const baseProbability = historicalRate ?? DEFAULT_PROBABILITY[risk.tier];
    const probability = r.has_open_promise ? Math.min(1, baseProbability + 0.2) : baseProbability;

    expected7Conservative += due7 * probability;
    expected30Conservative += due30 * probability;
  }

  return {
    totalOutstanding: Math.round(totalOutstanding),
    dueWithin7Days: Math.round(dueWithin7Days),
    dueWithin30Days: Math.round(dueWithin30Days),
    delayedExposure: Math.round(delayedExposure),
    highRiskReceivables: Math.round(highRiskReceivables),
    // Best case assumes everything due in the window is actually collected.
    expected7Days: { bestCase: Math.round(dueWithin7Days), conservative: Math.round(expected7Conservative) },
    expected30Days: { bestCase: Math.round(dueWithin30Days), conservative: Math.round(expected30Conservative) },
  };
}
