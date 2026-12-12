// Rule-based payment risk scoring — deterministic, computed live from real
// invoice/payment/follow-up history already in the database. This is NOT
// machine learning: every input is visible in the UI breakdown, and the
// weights below are the entire model. (Feature Tracker's "AI collection
// prioritisation" stays PLANNED — that would mean an actual trained model;
// this is a transparent, explainable scoring rule inspired by what
// competitors like Growfin/OptimAR/Kapittx surface, built without
// pretending to be AI it isn't.)
//
// Score is 0-100 (higher = riskier), split into five weighted factors that
// each cap out so one extreme invoice can't dominate the whole score:
//   - paid-late ratio (of invoices that are now fully paid, % paid after
//     their due date)                                            up to 30
//   - average age of currently overdue invoices, capped at 60 days  up to 25
//   - number of currently overdue invoices, capped at 5             up to 20
//   - broken promise-to-pay commitments, capped at 3                up to 15
//   - credit limit utilization (outstanding / credit limit), only
//     when a credit limit is actually set, capped at 150%           up to 10

import { db } from "@/db";
import { sql } from "drizzle-orm";

export type RiskInputs = {
  customerId: string;
  overdueInvoiceCount: number;
  avgDaysOverdue: number;
  paidLateCount: number;
  paidOnTimeCount: number;
  brokenPromiseCount: number;
  totalOutstanding: number;
  creditLimit: number | null;
};

export type RiskResult = {
  score: number;
  tier: "LOW" | "MEDIUM" | "HIGH";
  breakdown: {
    paidLateRatio: number;
    avgDaysOverdue: number;
    overdueInvoiceCount: number;
    brokenPromiseCount: number;
    creditUtilization: number | null;
  };
  /**
   * The score's full working, factor by factor. Shown in the UI so an owner
   * can see where a number came from and repeat it to the customer's face —
   * "you have 3 bills past due and broke 2 promised dates" rather than "our
   * system says 72". A score nobody can explain is a score nobody acts on.
   */
  factors: RiskFactor[];
};

export type RiskFactor = {
  key: "paidLate" | "overdueAge" | "overdueCount" | "brokenPromises" | "creditUsed";
  label: string;
  /** Plain language, safe to say out loud to the customer. */
  detail: string;
  points: number;
  maxPoints: number;
  /** True when this factor contributes nothing — shown greyed, not hidden. */
  clean: boolean;
};

export function computeRiskScore(input: RiskInputs): RiskResult {
  const paidTotal = input.paidLateCount + input.paidOnTimeCount;
  const paidLateRatio = paidTotal > 0 ? input.paidLateCount / paidTotal : 0;
  const creditUtilization =
    input.creditLimit && input.creditLimit > 0 ? input.totalOutstanding / input.creditLimit : null;

  const latePaymentScore = paidLateRatio * 30;
  const overdueAgeScore = Math.min(input.avgDaysOverdue / 60, 1) * 25;
  const overdueCountScore = Math.min(input.overdueInvoiceCount / 5, 1) * 20;
  const brokenPromiseScore = Math.min(input.brokenPromiseCount / 3, 1) * 15;
  const creditScore = creditUtilization !== null ? (Math.min(creditUtilization, 1.5) / 1.5) * 10 : 0;

  const score = Math.round(
    latePaymentScore + overdueAgeScore + overdueCountScore + brokenPromiseScore + creditScore
  );
  const tier: RiskResult["tier"] = score >= 60 ? "HIGH" : score >= 30 ? "MEDIUM" : "LOW";

  const r = (n: number) => Math.round(n * 10) / 10;
  const factors: RiskFactor[] = [
    {
      key: "paidLate",
      label: "Pays late",
      detail:
        paidTotal === 0
          ? "No settled bills yet, so there is no payment history to judge."
          : input.paidLateCount === 0
          ? `Paid all ${paidTotal} settled bill${paidTotal > 1 ? "s" : ""} on or before the due date.`
          : `Paid ${input.paidLateCount} of ${paidTotal} settled bills after the due date (${Math.round(paidLateRatio * 100)}%).`,
      points: r(latePaymentScore),
      maxPoints: 30,
      clean: latePaymentScore < 0.05,
    },
    {
      key: "overdueAge",
      label: "How long overdue",
      detail:
        input.avgDaysOverdue <= 0
          ? "Nothing is past its due date right now."
          : `Overdue bills are ${Math.round(input.avgDaysOverdue)} days past due on average${input.avgDaysOverdue >= 60 ? " (counted at the 60-day cap)" : ""}.`,
      points: r(overdueAgeScore),
      maxPoints: 25,
      clean: overdueAgeScore < 0.05,
    },
    {
      key: "overdueCount",
      label: "Bills past due",
      detail:
        input.overdueInvoiceCount === 0
          ? "No bills are past due."
          : `${input.overdueInvoiceCount} bill${input.overdueInvoiceCount > 1 ? "s are" : " is"} past due${input.overdueInvoiceCount >= 5 ? " (counted at the 5-bill cap)" : ""}.`,
      points: r(overdueCountScore),
      maxPoints: 20,
      clean: overdueCountScore < 0.05,
    },
    {
      key: "brokenPromises",
      label: "Broken promises",
      detail:
        input.brokenPromiseCount === 0
          ? "Has not missed a promised payment date."
          : `Missed ${input.brokenPromiseCount} promised payment date${input.brokenPromiseCount > 1 ? "s" : ""}${input.brokenPromiseCount >= 3 ? " (counted at the 3-promise cap)" : ""}.`,
      points: r(brokenPromiseScore),
      maxPoints: 15,
      clean: brokenPromiseScore < 0.05,
    },
    {
      key: "creditUsed",
      label: "Credit limit used",
      detail:
        creditUtilization === null
          ? "No credit limit set for this customer, so this is not counted."
          : `Using ${Math.round(creditUtilization * 100)}% of their credit limit${creditUtilization >= 1.5 ? " (counted at the 150% cap)" : ""}.`,
      points: r(creditScore),
      maxPoints: 10,
      clean: creditScore < 0.05,
    },
  ];

  return {
    score: Math.min(score, 100),
    tier,
    factors,
    breakdown: {
      paidLateRatio: Math.round(paidLateRatio * 100) / 100,
      avgDaysOverdue: Math.round(input.avgDaysOverdue),
      overdueInvoiceCount: input.overdueInvoiceCount,
      brokenPromiseCount: input.brokenPromiseCount,
      creditUtilization: creditUtilization !== null ? Math.round(creditUtilization * 100) / 100 : null,
    },
  };
}

// One aggregate query for every customer in an org — avoids N+1 queries on
// the customer list / collections worklist pages.
export async function fetchRiskInputsForOrg(organizationId: string): Promise<RiskInputs[]> {
  const rows = await db.execute<{
    customer_id: string;
    credit_limit: string | null;
    overdue_invoice_count: string;
    avg_days_overdue: string | null;
    paid_late_count: string;
    paid_on_time_count: string;
    broken_promise_count: string;
    total_outstanding: string;
  }>(sql`
    SELECT
      c.id AS customer_id,
      c.credit_limit AS credit_limit,
      COALESCE((
        SELECT COUNT(*) FROM invoices i
        WHERE i.customer_id = c.id AND i.status NOT IN ('CANCELLED','PAID','DISPUTED')
          AND i.due_date < NOW()
          AND i.amount > COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0)
      ), 0) AS overdue_invoice_count,
      COALESCE((
        SELECT AVG(EXTRACT(DAY FROM (NOW() - i.due_date)))
        FROM invoices i
        WHERE i.customer_id = c.id AND i.status NOT IN ('CANCELLED','PAID','DISPUTED')
          AND i.due_date < NOW()
          AND i.amount > COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0)
      ), 0) AS avg_days_overdue,
      COALESCE((
        SELECT COUNT(*) FROM invoices i
        WHERE i.customer_id = c.id AND i.status = 'PAID'
          AND (
            SELECT MAX(p.payment_date) FROM payments p
            JOIN payment_allocations pa ON pa.payment_id = p.id
            WHERE pa.invoice_id = i.id
          ) > i.due_date
      ), 0) AS paid_late_count,
      COALESCE((
        SELECT COUNT(*) FROM invoices i
        WHERE i.customer_id = c.id AND i.status = 'PAID'
          AND (
            SELECT MAX(p.payment_date) FROM payments p
            JOIN payment_allocations pa ON pa.payment_id = p.id
            WHERE pa.invoice_id = i.id
          ) <= i.due_date
      ), 0) AS paid_on_time_count,
      COALESCE((
        SELECT COUNT(*) FROM follow_ups f
        WHERE f.customer_id = c.id AND f.promise_to_pay_date IS NOT NULL
          AND f.promise_to_pay_date < NOW() AND f.status NOT IN ('RESOLVED')
      ), 0) AS broken_promise_count,
      COALESCE((
        SELECT SUM(i.amount - COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0))
        FROM invoices i WHERE i.customer_id = c.id AND i.status != 'CANCELLED'
      ), 0) AS total_outstanding
    FROM customers c
    WHERE c.organization_id = ${organizationId}
  `);

  return rows.map((r) => ({
    customerId: r.customer_id,
    overdueInvoiceCount: Number(r.overdue_invoice_count),
    avgDaysOverdue: Number(r.avg_days_overdue ?? 0),
    paidLateCount: Number(r.paid_late_count),
    paidOnTimeCount: Number(r.paid_on_time_count),
    brokenPromiseCount: Number(r.broken_promise_count),
    totalOutstanding: Number(r.total_outstanding),
    creditLimit: r.credit_limit !== null ? Number(r.credit_limit) : null,
  }));
}
