import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";

// Day-by-day new customers / invoices created / payments received for a
// chosen calendar month, so the Reports page can show "how much of X
// happened in November" as a real chart rather than a single static
// number. Every count/sum below is a live aggregate query — nothing here
// is hardcoded or estimated (spec section 9).
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const monthParam = req.nextUrl.searchParams.get("month") ?? "";
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam)) {
      throw new ValidationError("Query param 'month' must be in YYYY-MM format.");
    }

    const orgId = user.organizationId;
    const monthStart = `${monthParam}-01`;

    const rows = await db.execute<{
      day: string;
      new_customers: number;
      invoices_created: number;
      payments_received_count: number;
      payments_received_amount: number;
    }>(sql`
      WITH bounds AS (
        SELECT ${monthStart}::date AS start_day,
               (${monthStart}::date + INTERVAL '1 month')::date AS end_day
      ),
      days AS (
        SELECT generate_series(
          (SELECT start_day FROM bounds),
          (SELECT end_day FROM bounds) - INTERVAL '1 day',
          INTERVAL '1 day'
        )::date AS day
      ),
      cust AS (
        SELECT created_at::date AS day, COUNT(*) AS cnt
        FROM customers
        WHERE organization_id = ${orgId}
          AND created_at >= (SELECT start_day FROM bounds)
          AND created_at < (SELECT end_day FROM bounds)
        GROUP BY 1
      ),
      inv AS (
        SELECT invoice_date::date AS day, COUNT(*) AS cnt
        FROM invoices
        WHERE organization_id = ${orgId}
          AND status != 'CANCELLED'
          AND invoice_date >= (SELECT start_day FROM bounds)
          AND invoice_date < (SELECT end_day FROM bounds)
        GROUP BY 1
      ),
      pay AS (
        SELECT payment_date::date AS day, COUNT(*) AS cnt, SUM(amount) AS total
        FROM payments
        WHERE organization_id = ${orgId}
          AND payment_date >= (SELECT start_day FROM bounds)
          AND payment_date < (SELECT end_day FROM bounds)
        GROUP BY 1
      )
      SELECT
        days.day::text AS day,
        COALESCE(cust.cnt, 0) AS new_customers,
        COALESCE(inv.cnt, 0) AS invoices_created,
        COALESCE(pay.cnt, 0) AS payments_received_count,
        COALESCE(pay.total, 0) AS payments_received_amount
      FROM days
      LEFT JOIN cust ON cust.day = days.day
      LEFT JOIN inv ON inv.day = days.day
      LEFT JOIN pay ON pay.day = days.day
      ORDER BY days.day
    `);

    const daily = rows.map((r) => ({
      day: r.day,
      newCustomers: Number(r.new_customers),
      invoicesCreated: Number(r.invoices_created),
      paymentsReceivedCount: Number(r.payments_received_count),
      paymentsReceivedAmount: Number(r.payments_received_amount),
    }));

    const totals = daily.reduce(
      (acc, d) => ({
        newCustomers: acc.newCustomers + d.newCustomers,
        invoicesCreated: acc.invoicesCreated + d.invoicesCreated,
        paymentsReceivedCount: acc.paymentsReceivedCount + d.paymentsReceivedCount,
        paymentsReceivedAmount: acc.paymentsReceivedAmount + d.paymentsReceivedAmount,
      }),
      { newCustomers: 0, invoicesCreated: 0, paymentsReceivedCount: 0, paymentsReceivedAmount: 0 }
    );

    return NextResponse.json({ month: monthParam, daily, totals });
  } catch (err) {
    return errorResponse(err);
  }
}
