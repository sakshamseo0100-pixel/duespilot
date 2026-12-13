// Customer payment behaviour intelligence — turns the raw invoice/payment/
// follow-up history already in the database into a readable profile:
// "this customer usually pays N days after the due date." Like risk-score.ts,
// this is a deterministic computation over real rows, not a trained model.

import { db } from "@/db";
import { sql } from "drizzle-orm";

export type PaymentBehaviour = {
  customerId: string;
  settledInvoiceCount: number;
  avgPaymentDelayDays: number | null; // positive = late, negative/0 = early or on time
  onTimeRate: number | null; // 0-100, % of settled invoices paid by their due date
  promiseKeptRate: number | null; // 0-100, % of past promise-to-pay dates actually honoured
  promiseCount: number;
  trend: "IMPROVING" | "WORSENING" | "STEADY" | "NOT_ENOUGH_DATA";
};

function trendFrom(recentAvg: number | null, olderAvg: number | null): PaymentBehaviour["trend"] {
  if (recentAvg === null || olderAvg === null) return "NOT_ENOUGH_DATA";
  const diff = recentAvg - olderAvg;
  if (diff <= -2) return "IMPROVING"; // paying faster than before
  if (diff >= 2) return "WORSENING"; // paying slower than before
  return "STEADY";
}

export async function getPaymentBehaviour(customerId: string): Promise<PaymentBehaviour> {
  const [row] = await db.execute<{
    settled_count: string;
    avg_delay: string | null;
    on_time_count: string;
    recent_avg_delay: string | null;
    older_avg_delay: string | null;
    promise_count: string;
    promise_kept_count: string;
  }>(sql`
    SELECT
      COALESCE((
        SELECT COUNT(*) FROM invoices i
        WHERE i.customer_id = ${customerId} AND i.status = 'PAID'
      ), 0) AS settled_count,
      (
        SELECT AVG(EXTRACT(DAY FROM (
          (SELECT MAX(p.payment_date) FROM payments p
           JOIN payment_allocations pa ON pa.payment_id = p.id
           WHERE pa.invoice_id = i.id) - i.due_date
        )))
        FROM invoices i WHERE i.customer_id = ${customerId} AND i.status = 'PAID'
      ) AS avg_delay,
      COALESCE((
        SELECT COUNT(*) FROM invoices i
        WHERE i.customer_id = ${customerId} AND i.status = 'PAID'
          AND (SELECT MAX(p.payment_date) FROM payments p
               JOIN payment_allocations pa ON pa.payment_id = p.id
               WHERE pa.invoice_id = i.id) <= i.due_date
      ), 0) AS on_time_count,
      (
        SELECT AVG(EXTRACT(DAY FROM (
          (SELECT MAX(p.payment_date) FROM payments p
           JOIN payment_allocations pa ON pa.payment_id = p.id
           WHERE pa.invoice_id = i.id) - i.due_date
        )))
        FROM invoices i
        WHERE i.customer_id = ${customerId} AND i.status = 'PAID' AND i.due_date >= NOW() - INTERVAL '90 days'
      ) AS recent_avg_delay,
      (
        SELECT AVG(EXTRACT(DAY FROM (
          (SELECT MAX(p.payment_date) FROM payments p
           JOIN payment_allocations pa ON pa.payment_id = p.id
           WHERE pa.invoice_id = i.id) - i.due_date
        )))
        FROM invoices i
        WHERE i.customer_id = ${customerId} AND i.status = 'PAID'
          AND i.due_date < NOW() - INTERVAL '90 days' AND i.due_date >= NOW() - INTERVAL '180 days'
      ) AS older_avg_delay,
      COALESCE((
        SELECT COUNT(*) FROM follow_ups f
        WHERE f.customer_id = ${customerId} AND f.promise_to_pay_date IS NOT NULL
          AND f.promise_to_pay_date < NOW()
      ), 0) AS promise_count,
      COALESCE((
        SELECT COUNT(*) FROM follow_ups f
        WHERE f.customer_id = ${customerId} AND f.promise_to_pay_date IS NOT NULL
          AND f.promise_to_pay_date < NOW()
          AND (
            f.invoice_id IS NULL
            OR (SELECT i.amount - COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0)
                FROM invoices i WHERE i.id = f.invoice_id) <= 0.01
          )
      ), 0) AS promise_kept_count
  `);

  const settledCount = Number(row?.settled_count ?? 0);
  const onTimeCount = Number(row?.on_time_count ?? 0);
  const promiseCount = Number(row?.promise_count ?? 0);
  const promiseKeptCount = Number(row?.promise_kept_count ?? 0);

  return {
    customerId,
    settledInvoiceCount: settledCount,
    avgPaymentDelayDays: row?.avg_delay != null ? Math.round(Number(row.avg_delay) * 10) / 10 : null,
    onTimeRate: settledCount > 0 ? Math.round((onTimeCount / settledCount) * 1000) / 10 : null,
    promiseKeptRate: promiseCount > 0 ? Math.round((promiseKeptCount / promiseCount) * 1000) / 10 : null,
    promiseCount,
    trend: trendFrom(
      row?.recent_avg_delay != null ? Number(row.recent_avg_delay) : null,
      row?.older_avg_delay != null ? Number(row.older_avg_delay) : null
    ),
  };
}
