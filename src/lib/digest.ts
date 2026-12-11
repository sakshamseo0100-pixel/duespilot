// Owner digests — a short "how are my receivables doing" email sent to the
// organization's OWNER/ADMIN users by the same daily cron that runs the
// customer reminders (/api/cron/reminders).
//
//   Daily  — yesterday's collections, what became overdue, what's due in the
//            next 7 days, top overdue customers. Opt-in per org
//            (organizations.digestDailyEnabled).
//   Weekly — Monday-morning version covering the past 7 days plus the ageing
//            buckets. Opt-in per org (organizations.digestWeeklyEnabled); the
//            cron calls this every day and we only act when it's Monday.
//
// Every number is a live aggregate over invoices / payments / allocations —
// same queries as the Reports summary — never cached or made up. Delivery
// uses the same Resend sender as reminders; on the free tier that only
// reaches the Resend account's own verified address, so a failed send is
// logged to the console but never throws (the cron must still finish).

import { db } from "@/db";
import { organizations, users } from "@/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { sendEmail, emailConfigured } from "@/lib/email";

export type DigestKind = "DAILY" | "WEEKLY";

export type DigestRunResult = {
  kind: DigestKind;
  organizationsProcessed: number;
  recipients: number;
  sent: number;
  failed: number;
};

type DigestData = {
  totalOutstanding: number;
  overdueAmount: number;
  overdueCount: number;
  dueNext7Days: number;
  collected: number; // in the window
  collectedCount: number;
  newlyOverdueCount: number; // invoices whose due date fell inside the window
  topOverdue: { name: string; amount: number; daysOverdue: number }[];
  ageing: { label: string; amount: number }[];
};

async function loadDigestData(orgId: string, windowDays: number): Promise<DigestData> {
  const totals = await db.execute<{
    total_outstanding: number;
    overdue_amount: number;
    overdue_count: number;
    due_next_7: number;
    newly_overdue: number;
  }>(sql`
    SELECT
      COALESCE(SUM(CASE WHEN i.status NOT IN ('CANCELLED') THEN i.amount - alloc.allocated ELSE 0 END), 0) AS total_outstanding,
      COALESCE(SUM(CASE WHEN i.status NOT IN ('CANCELLED','PAID') AND i.due_date < NOW() AND (i.amount - alloc.allocated) > 0.01 THEN i.amount - alloc.allocated ELSE 0 END), 0) AS overdue_amount,
      COALESCE(SUM(CASE WHEN i.status NOT IN ('CANCELLED','PAID') AND i.due_date < NOW() AND (i.amount - alloc.allocated) > 0.01 THEN 1 ELSE 0 END), 0) AS overdue_count,
      COALESCE(SUM(CASE WHEN i.status NOT IN ('CANCELLED','PAID') AND i.due_date >= NOW() AND i.due_date <= NOW() + INTERVAL '7 days' THEN i.amount - alloc.allocated ELSE 0 END), 0) AS due_next_7,
      COALESCE(SUM(CASE WHEN i.status NOT IN ('CANCELLED','PAID') AND i.due_date < NOW() AND i.due_date >= NOW() - (${windowDays} || ' days')::interval AND (i.amount - alloc.allocated) > 0.01 THEN 1 ELSE 0 END), 0) AS newly_overdue
    FROM invoices i
    LEFT JOIN LATERAL (
      SELECT COALESCE(SUM(pa.amount), 0) AS allocated FROM payment_allocations pa WHERE pa.invoice_id = i.id
    ) alloc ON true
    WHERE i.organization_id = ${orgId}
  `);

  const collected = await db.execute<{ total: number; count: number }>(sql`
    SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count
    FROM payments
    WHERE organization_id = ${orgId} AND payment_date >= NOW() - (${windowDays} || ' days')::interval
  `);

  const topOverdue = await db.execute<{ business_name: string; amount: number; days_overdue: number }>(sql`
    SELECT c.business_name, SUM(i.amount - alloc.allocated) AS amount,
           MAX(EXTRACT(DAY FROM NOW() - i.due_date))::int AS days_overdue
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
    LIMIT 5
  `);

  const ageing = await db.execute<{ bucket: string; amount: number }>(sql`
    SELECT
      CASE
        WHEN i.due_date >= NOW() THEN 'Not due'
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

  const ORDER = ["Not due", "0-15 days", "16-30 days", "31-60 days", "60+ days"];
  const t = totals[0];
  return {
    totalOutstanding: Number(t?.total_outstanding ?? 0),
    overdueAmount: Number(t?.overdue_amount ?? 0),
    overdueCount: Number(t?.overdue_count ?? 0),
    dueNext7Days: Number(t?.due_next_7 ?? 0),
    newlyOverdueCount: Number(t?.newly_overdue ?? 0),
    collected: Number(collected[0]?.total ?? 0),
    collectedCount: Number(collected[0]?.count ?? 0),
    topOverdue: topOverdue.map((r) => ({
      name: r.business_name,
      amount: Number(r.amount),
      daysOverdue: Number(r.days_overdue),
    })),
    ageing: ageing
      .map((r) => ({ label: r.bucket, amount: Number(r.amount) }))
      .sort((a, b) => ORDER.indexOf(a.label) - ORDER.indexOf(b.label)),
  };
}

function inr(n: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
}
function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function buildDigestEmail(p: { kind: DigestKind; orgName: string; data: DigestData; appUrl: string }): {
  subject: string;
  html: string;
} {
  const { data: d } = p;
  const windowLabel = p.kind === "DAILY" ? "yesterday" : "last 7 days";
  const dateStr = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const subject =
    p.kind === "DAILY"
      ? `Daily receivables: ${inr(d.collected)} collected, ${inr(d.overdueAmount)} overdue — ${dateStr}`
      : `Weekly receivables digest — ${dateStr}`;

  const stat = (label: string, value: string, sub?: string) => `
    <td style="padding: 10px 12px; border: 1px solid #e5e9f0; border-radius: 8px; vertical-align: top;">
      <div style="font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: #52627a;">${label}</div>
      <div style="font-size: 18px; font-weight: 700; color: #10243a; margin-top: 2px;">${value}</div>
      ${sub ? `<div style="font-size: 11px; color: #52627a; margin-top: 2px;">${sub}</div>` : ""}
    </td>`;

  const topRows = d.topOverdue.length
    ? d.topOverdue
        .map(
          (c) =>
            `<tr><td style="padding: 6px 8px; border-bottom: 1px solid #eef1f5;">${esc(c.name)}</td>
             <td style="padding: 6px 8px; border-bottom: 1px solid #eef1f5; text-align: right;">${inr(c.amount)}</td>
             <td style="padding: 6px 8px; border-bottom: 1px solid #eef1f5; text-align: right; color: #52627a;">${c.daysOverdue}d</td></tr>`
        )
        .join("")
    : `<tr><td colspan="3" style="padding: 8px; color: #52627a;">Nothing overdue right now.</td></tr>`;

  const ageingBlock =
    p.kind === "WEEKLY"
      ? `<h3 style="font-size: 13px; margin: 20px 0 6px; color: #10243a;">Ageing</h3>
         <table style="border-collapse: collapse; width: 100%; font-size: 13px;">
           ${d.ageing
             .map(
               (b) =>
                 `<tr><td style="padding: 4px 8px; color: #52627a;">${esc(b.label)}</td><td style="padding: 4px 8px; text-align: right;">${inr(b.amount)}</td></tr>`
             )
             .join("")}
         </table>`
      : "";

  const html = `
    <div style="font-family: sans-serif; font-size: 14px; color: #10243a; max-width: 560px;">
      <p style="margin: 0 0 4px; font-size: 12px; color: #52627a;">${esc(p.orgName)} · ${p.kind === "DAILY" ? "Daily" : "Weekly"} receivables digest · ${dateStr}</p>
      <h2 style="margin: 0 0 14px; font-size: 18px;">Here's where your money stands</h2>
      <table style="border-collapse: separate; border-spacing: 8px 0; width: 100%; margin-left: -8px;"><tr>
        ${stat("Collected " + windowLabel, inr(d.collected), `${d.collectedCount} payment${d.collectedCount === 1 ? "" : "s"}`)}
        ${stat("Total overdue", inr(d.overdueAmount), `${d.overdueCount} invoice${d.overdueCount === 1 ? "" : "s"}`)}
      </tr><tr>
        ${stat("Became overdue " + windowLabel, String(d.newlyOverdueCount), "invoices")}
        ${stat("Due in next 7 days", inr(d.dueNext7Days))}
      </tr></table>
      <p style="margin: 12px 0 0; font-size: 13px; color: #52627a;">Total outstanding across all customers: <strong style="color: #10243a;">${inr(d.totalOutstanding)}</strong></p>

      <h3 style="font-size: 13px; margin: 20px 0 6px;">Top overdue customers</h3>
      <table style="border-collapse: collapse; width: 100%; font-size: 13px;">
        <tr style="color: #52627a; font-size: 11px; text-transform: uppercase;"><th style="text-align: left; padding: 4px 8px;">Customer</th><th style="text-align: right; padding: 4px 8px;">Outstanding</th><th style="text-align: right; padding: 4px 8px;">Oldest</th></tr>
        ${topRows}
      </table>
      ${ageingBlock}

      <p style="margin: 22px 0 0;"><a href="${p.appUrl}/dashboard/collections" style="display: inline-block; background: #1d4ed8; color: #fff; text-decoration: none; padding: 9px 14px; border-radius: 8px; font-size: 13px; font-weight: 600;">Open collections worklist</a></p>
      <p style="margin: 18px 0 0; font-size: 11px; color: #8a97ab;">You're getting this because the ${p.kind === "DAILY" ? "daily" : "weekly"} digest is switched on under Dashboard › Reminders. Any owner or admin can turn it off there.</p>
    </div>
  `;
  return { subject, html };
}

export async function runOwnerDigests(now = new Date()): Promise<DigestRunResult[]> {
  const isMonday = now.getDay() === 1;
  const kinds: DigestKind[] = isMonday ? ["DAILY", "WEEKLY"] : ["DAILY"];
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://duespilot-nine.vercel.app";
  const results: DigestRunResult[] = [];

  for (const kind of kinds) {
    const result: DigestRunResult = { kind, organizationsProcessed: 0, recipients: 0, sent: 0, failed: 0 };
    const orgs = await db
      .select({ id: organizations.id, name: organizations.name })
      .from(organizations)
      .where(and(eq(organizations.status, "ACTIVE"), kind === "DAILY" ? eq(organizations.digestDailyEnabled, true) : eq(organizations.digestWeeklyEnabled, true)));

    for (const org of orgs) {
      result.organizationsProcessed += 1;
      const recipients = await db
        .select({ email: users.email, name: users.name })
        .from(users)
        .where(and(eq(users.organizationId, org.id), eq(users.active, true), inArray(users.role, ["OWNER", "ADMIN"])));
      if (recipients.length === 0) continue;

      const data = await loadDigestData(org.id, kind === "DAILY" ? 1 : 7);
      const { subject, html } = buildDigestEmail({ kind, orgName: org.name, data, appUrl });

      for (const r of recipients) {
        result.recipients += 1;
        const res = emailConfigured()
          ? await sendEmail({ to: r.email, subject, html })
          : { ok: false, error: "RESEND_API_KEY is not set." };
        if (res.ok) result.sent += 1;
        else {
          result.failed += 1;
          console.error(`[digest/${kind}] ${org.name} → ${r.email} failed:`, res.error);
        }
      }
    }
    results.push(result);
  }
  return results;
}
