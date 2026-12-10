import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 2 * 366;

// Day-by-day new customers / invoices created / payments received for any
// [start, end] date range (inclusive) — backs the date-range picker on both
// the Reports page and the Overview dashboard. Every number is a live
// aggregate query against this org's own records (generate_series ensures
// every day appears, even at zero), nothing here is estimated or cached.
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const start = req.nextUrl.searchParams.get("start") ?? "";
    const end = req.nextUrl.searchParams.get("end") ?? "";
    if (!DATE_RE.test(start) || !DATE_RE.test(end)) {
      throw new ValidationError("Query params 'start' and 'end' must be in YYYY-MM-DD format.");
    }
    if (start > end) {
      throw new ValidationError("'start' must not be after 'end'.");
    }
    const spanDays = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1;
    if (spanDays > MAX_RANGE_DAYS) {
      throw new ValidationError(`That range is too wide — the max is ${MAX_RANGE_DAYS} days.`);
    }

    const orgId = user.organizationId;

    const rows = await db.execute<{
      day: string;
      new_customers: number;
      invoices_created: number;
      payments_received_count: number;
      payments_received_amount: number;
      disputes_raised: number;
      reconciliations_count: number;
    }>(sql`
      WITH bounds AS (
        SELECT ${start}::date AS start_day, (${end}::date + INTERVAL '1 day') AS end_day_excl
      ),
      days AS (
        SELECT generate_series((SELECT start_day FROM bounds), ${end}::date, INTERVAL '1 day')::date AS day
      ),
      cust AS (
        SELECT created_at::date AS day, COUNT(*) AS cnt
        FROM customers
        WHERE organization_id = ${orgId}
          AND created_at >= (SELECT start_day FROM bounds)
          AND created_at < (SELECT end_day_excl FROM bounds)
        GROUP BY 1
      ),
      inv AS (
        SELECT invoice_date::date AS day, COUNT(*) AS cnt
        FROM invoices
        WHERE organization_id = ${orgId}
          AND status != 'CANCELLED'
          AND invoice_date >= (SELECT start_day FROM bounds)
          AND invoice_date < (SELECT end_day_excl FROM bounds)
        GROUP BY 1
      ),
      pay AS (
        SELECT payment_date::date AS day, COUNT(*) AS cnt, SUM(amount) AS total
        FROM payments
        WHERE organization_id = ${orgId}
          AND payment_date >= (SELECT start_day FROM bounds)
          AND payment_date < (SELECT end_day_excl FROM bounds)
        GROUP BY 1
      ),
      disp AS (
        SELECT created_at::date AS day, COUNT(*) AS cnt
        FROM disputes
        WHERE organization_id = ${orgId}
          AND created_at >= (SELECT start_day FROM bounds)
          AND created_at < (SELECT end_day_excl FROM bounds)
        GROUP BY 1
      ),
      recon AS (
        -- Each payment-allocation row is one reconciliation action (matching
        -- a payment to an invoice), scoped to the org via its payment.
        SELECT pa.created_at::date AS day, COUNT(*) AS cnt
        FROM payment_allocations pa
        JOIN payments p ON p.id = pa.payment_id
        WHERE p.organization_id = ${orgId}
          AND pa.created_at >= (SELECT start_day FROM bounds)
          AND pa.created_at < (SELECT end_day_excl FROM bounds)
        GROUP BY 1
      )
      SELECT
        days.day::text AS day,
        COALESCE(cust.cnt, 0) AS new_customers,
        COALESCE(inv.cnt, 0) AS invoices_created,
        COALESCE(pay.cnt, 0) AS payments_received_count,
        COALESCE(pay.total, 0) AS payments_received_amount,
        COALESCE(disp.cnt, 0) AS disputes_raised,
        COALESCE(recon.cnt, 0) AS reconciliations_count
      FROM days
      LEFT JOIN cust ON cust.day = days.day
      LEFT JOIN inv ON inv.day = days.day
      LEFT JOIN pay ON pay.day = days.day
      LEFT JOIN disp ON disp.day = days.day
      LEFT JOIN recon ON recon.day = days.day
      ORDER BY days.day
    `);

    const daily = rows.map((r) => ({
      day: r.day,
      newCustomers: Number(r.new_customers),
      invoicesCreated: Number(r.invoices_created),
      paymentsReceivedCount: Number(r.payments_received_count),
      paymentsReceivedAmount: Number(r.payments_received_amount),
      disputesRaised: Number(r.disputes_raised),
      reconciliationsCount: Number(r.reconciliations_count),
    }));

    const totals = daily.reduce(
      (acc, d) => ({
        newCustomers: acc.newCustomers + d.newCustomers,
        invoicesCreated: acc.invoicesCreated + d.invoicesCreated,
        paymentsReceivedCount: acc.paymentsReceivedCount + d.paymentsReceivedCount,
        paymentsReceivedAmount: acc.paymentsReceivedAmount + d.paymentsReceivedAmount,
        disputesRaised: acc.disputesRaised + d.disputesRaised,
        reconciliationsCount: acc.reconciliationsCount + d.reconciliationsCount,
      }),
      { newCustomers: 0, invoicesCreated: 0, paymentsReceivedCount: 0, paymentsReceivedAmount: 0, disputesRaised: 0, reconciliationsCount: 0 }
    );

    return NextResponse.json({ start, end, daily, totals });
  } catch (err) {
    return errorResponse(err);
  }
}
