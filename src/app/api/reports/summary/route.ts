import { NextResponse } from "next/server";
import { db } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";
import { sql } from "drizzle-orm";

// Every number here is a live aggregate query against stored invoice /
// payment / allocation rows — nothing is hardcoded (spec section 9).
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const orgId = user.organizationId;

    const totalsRows = await db.execute<{
      total_outstanding: number;
      overdue_amount: number;
      due_this_week: number;
    }>(sql`
      SELECT
        COALESCE(SUM(CASE WHEN i.status NOT IN ('CANCELLED') THEN i.amount - alloc.allocated ELSE 0 END), 0) AS total_outstanding,
        COALESCE(SUM(CASE WHEN i.status NOT IN ('CANCELLED','PAID') AND i.due_date < NOW() AND (i.amount - alloc.allocated) > 0.01 THEN i.amount - alloc.allocated ELSE 0 END), 0) AS overdue_amount,
        COALESCE(SUM(CASE WHEN i.status NOT IN ('CANCELLED','PAID') AND i.due_date >= NOW() AND i.due_date <= NOW() + INTERVAL '7 days' THEN i.amount - alloc.allocated ELSE 0 END), 0) AS due_this_week
      FROM invoices i
      LEFT JOIN LATERAL (
        SELECT COALESCE(SUM(pa.amount), 0) AS allocated FROM payment_allocations pa WHERE pa.invoice_id = i.id
      ) alloc ON true
      WHERE i.organization_id = ${orgId}
    `);

    const paidThisMonthRows = await db.execute<{ total: number }>(sql`
      SELECT COALESCE(SUM(amount), 0) AS total
      FROM payments
      WHERE organization_id = ${orgId} AND payment_date >= NOW() - INTERVAL '30 days'
    `);

    const ageingRows = await db.execute<{ bucket: string; amount: number }>(sql`
      SELECT
        CASE
          WHEN i.due_date >= NOW() THEN 'Not Due'
          WHEN NOW() - i.due_date <= INTERVAL '15 days' THEN '0-15 days'
          WHEN NOW() - i.due_date <= INTERVAL '30 days' THEN '16-30 days'
          WHEN NOW() - i.due_date <= INTERVAL '60 days' THEN '31-60 days'
          ELSE '60+ days'
        END AS bucket,
        SUM(i.amount - alloc.allocated) AS amount
      FROM invoices i
      LEFT JOIN LATERAL (
        SELECT COALESCE(SUM(pa.amount), 0) AS allocated FROM payment_allocations pa WHERE pa.invoice_id = i.id
      ) alloc ON true
      WHERE i.organization_id = ${orgId}
        AND i.status NOT IN ('CANCELLED', 'PAID')
        AND (i.amount - alloc.allocated) > 0.01
      GROUP BY bucket
    `);

    const topOverdueRows = await db.execute<{
      customer_id: string;
      business_name: string;
      amount: number;
    }>(sql`
      SELECT c.id AS customer_id, c.business_name, SUM(i.amount - alloc.allocated) AS amount
      FROM invoices i
      INNER JOIN customers c ON c.id = i.customer_id
      LEFT JOIN LATERAL (
        SELECT COALESCE(SUM(pa.amount), 0) AS allocated FROM payment_allocations pa WHERE pa.invoice_id = i.id
      ) alloc ON true
      WHERE i.organization_id = ${orgId}
        AND i.status NOT IN ('CANCELLED', 'PAID')
        AND i.due_date < NOW()
        AND (i.amount - alloc.allocated) > 0.01
      GROUP BY c.id, c.business_name
      ORDER BY amount DESC
      LIMIT 8
    `);

    const monthlyTrendRows = await db.execute<{
      month: string;
      invoiced: number;
      collected: number;
    }>(sql`
      SELECT
        to_char(months.month, 'Mon') AS month,
        COALESCE((
          SELECT SUM(i.amount) FROM invoices i
          WHERE i.organization_id = ${orgId} AND i.status != 'CANCELLED'
            AND date_trunc('month', i.invoice_date) = months.month
        ), 0) AS invoiced,
        COALESCE((
          SELECT SUM(p.amount) FROM payments p
          WHERE p.organization_id = ${orgId}
            AND date_trunc('month', p.payment_date) = months.month
        ), 0) AS collected
      FROM (
        SELECT date_trunc('month', NOW()) - (n || ' months')::interval AS month
        FROM generate_series(5, 0, -1) AS n
      ) months
      ORDER BY months.month
    `);

    const disputeSummaryRows = await db.execute<{ status: string; count: number }>(sql`
      SELECT status, COUNT(*) AS count FROM disputes WHERE organization_id = ${orgId} GROUP BY status
    `);

    const followUpPerfRows = await db.execute<{ status: string; count: number }>(sql`
      SELECT status, COUNT(*) AS count FROM follow_ups WHERE organization_id = ${orgId} GROUP BY status
    `);

    const t = totalsRows[0] ?? { total_outstanding: 0, overdue_amount: 0, due_this_week: 0 };

    return NextResponse.json({
      totals: {
        totalOutstanding: Number(t.total_outstanding),
        overdueAmount: Number(t.overdue_amount),
        dueThisWeek: Number(t.due_this_week),
        paidLast30Days: Number(paidThisMonthRows[0]?.total ?? 0),
      },
      ageingBuckets: ageingRows.map((r) => ({ label: r.bucket, amount: Number(r.amount) })),
      topOverdueCustomers: topOverdueRows.map((r) => ({
        customerId: r.customer_id,
        name: r.business_name,
        amount: Number(r.amount),
      })),
      monthlyTrend: monthlyTrendRows.map((r) => ({
        month: r.month,
        invoiced: Number(r.invoiced),
        collected: Number(r.collected),
      })),
      disputeSummary: disputeSummaryRows.map((r) => ({ status: r.status, count: Number(r.count) })),
      followUpPerformance: followUpPerfRows.map((r) => ({ status: r.status, count: Number(r.count) })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
