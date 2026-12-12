import { NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";

// "Who to call today" — the first thing an owner wants on screen in the
// morning, in the order they actually work: whoever broke a promised
// payment date first, then whoever owes the most and is furthest past due.
//
// One query, built straight from invoices / payment allocations /
// follow-ups. Everything a person needs to pick up the phone is in the row
// itself (amount, days late, the number to dial, what they said last time)
// so nobody has to open a second screen mid-call.
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const rows = await db.execute<{
      customer_id: string;
      business_name: string;
      contact_person: string;
      phone: string;
      outstanding: string;
      overdue_amount: string;
      overdue_count: string;
      days_late: string | null;
      stuck_60_plus: string;
      promise_date: string | null;
      promise_broken: boolean | null;
      last_contact_at: string | null;
      last_channel: string | null;
      last_note: string | null;
    }>(sql`
      WITH inv AS (
        SELECT
          i.customer_id,
          i.due_date,
          i.status,
          i.amount - COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0) AS outstanding
        FROM invoices i
        WHERE i.organization_id = ${user.organizationId} AND i.status <> 'CANCELLED'
      ),
      agg AS (
        SELECT
          customer_id,
          SUM(outstanding) AS outstanding,
          SUM(CASE WHEN due_date < NOW() AND outstanding > 0.01 THEN outstanding ELSE 0 END) AS overdue_amount,
          COUNT(*) FILTER (WHERE due_date < NOW() AND outstanding > 0.01) AS overdue_count,
          MAX(CASE WHEN due_date < NOW() AND outstanding > 0.01
                   THEN EXTRACT(DAY FROM NOW() - due_date) END)::int AS days_late,
          SUM(CASE WHEN due_date < NOW() - INTERVAL '60 days' AND outstanding > 0.01 THEN outstanding ELSE 0 END) AS stuck_60_plus
        FROM inv
        GROUP BY customer_id
      ),
      latest_promise AS (
        SELECT DISTINCT ON (f.customer_id)
          f.customer_id,
          f.promise_to_pay_date AS promise_date,
          (f.promise_to_pay_date < NOW()) AS promise_broken
        FROM follow_ups f
        WHERE f.organization_id = ${user.organizationId}
          AND f.status = 'PROMISE_TO_PAY'
          AND f.promise_to_pay_date IS NOT NULL
        ORDER BY f.customer_id, f.promise_to_pay_date DESC
      ),
      latest_contact AS (
        SELECT DISTINCT ON (f.customer_id)
          f.customer_id,
          f.last_contact_at,
          f.channel AS last_channel,
          f.next_action AS last_note
        FROM follow_ups f
        WHERE f.organization_id = ${user.organizationId} AND f.last_contact_at IS NOT NULL
        ORDER BY f.customer_id, f.last_contact_at DESC
      )
      SELECT
        c.id AS customer_id,
        c.business_name,
        c.contact_person,
        c.phone,
        agg.outstanding,
        agg.overdue_amount,
        agg.overdue_count,
        agg.days_late,
        agg.stuck_60_plus,
        lp.promise_date,
        lp.promise_broken,
        lc.last_contact_at,
        lc.last_channel,
        lc.last_note
      FROM agg
      INNER JOIN customers c ON c.id = agg.customer_id
      LEFT JOIN latest_promise lp ON lp.customer_id = agg.customer_id
      LEFT JOIN latest_contact lc ON lc.customer_id = agg.customer_id
      WHERE agg.overdue_amount > 0.01
      ORDER BY
        (lp.promise_broken IS TRUE) DESC,
        agg.overdue_amount DESC
      LIMIT 12
    `);

    const list = rows.map((r) => ({
      customerId: r.customer_id,
      businessName: r.business_name,
      contactPerson: r.contact_person,
      phone: r.phone,
      outstanding: Number(r.outstanding),
      overdueAmount: Number(r.overdue_amount),
      overdueCount: Number(r.overdue_count),
      daysLate: r.days_late === null ? 0 : Number(r.days_late),
      promiseDate: r.promise_date,
      promiseBroken: r.promise_broken === true,
      lastContactAt: r.last_contact_at,
      lastChannel: r.last_channel,
      lastNote: r.last_note,
    }));

    // The one number they asked to see above everything else.
    const stuck = await db.execute<{ amount: string; count: string }>(sql`
      SELECT
        COALESCE(SUM(i.amount - COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0)), 0) AS amount,
        COUNT(*) AS count
      FROM invoices i
      WHERE i.organization_id = ${user.organizationId}
        AND i.status <> 'CANCELLED'
        AND i.due_date < NOW() - INTERVAL '60 days'
        AND (i.amount - COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0)) > 0.01
    `);

    return NextResponse.json({
      callList: list,
      stuckOver60: { amount: Number(stuck[0]?.amount ?? 0), count: Number(stuck[0]?.count ?? 0) },
      brokenPromiseCount: list.filter((l) => l.promiseBroken).length,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
