// Monthly ledger auto-share — run daily by /api/cron/reminders; only acts
// on the org's configured day of the month.
//
// Every customer with an email on file and a non-zero balance gets a
// statement email: open invoices with due dates and what's outstanding,
// plus a link to their self-service portal (src/lib/portal.ts) where they
// can see the live version and report payments. Delivery is logged in
// reminder_logs (type LEDGER) so it shows in the Reminder Activity log with
// the same SENT/FAILED/SKIPPED outcomes as everything else we send.

import { db } from "@/db";
import { organizations, customers, reminderLogs } from "@/db/schema";
import { and, eq, isNotNull, gte } from "drizzle-orm";
import { sendEmail, emailConfigured, fromWithName, getOrgOwnerEmail } from "@/lib/email";
import { ensurePortalToken, portalUrl, loadPortalStatement } from "@/lib/portal";

export type LedgerShareResult = { organizationsProcessed: number; customers: number; sent: number; failed: number; skipped: number };

function inr(n: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
}
function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export async function runLedgerAutoshare(now = new Date()): Promise<LedgerShareResult> {
  const result: LedgerShareResult = { organizationsProcessed: 0, customers: 0, sent: 0, failed: 0, skipped: 0 };
  const dayOfMonth = now.getDate();

  const orgs = await db
    .select({ id: organizations.id, name: organizations.name })
    .from(organizations)
    .where(
      and(
        eq(organizations.status, "ACTIVE"),
        eq(organizations.ledgerAutoshareEnabled, true),
        eq(organizations.ledgerAutoshareDay, dayOfMonth)
      )
    );

  // Idempotency: one ledger per customer per calendar month.
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  for (const org of orgs) {
    result.organizationsProcessed += 1;
    // So "reply to this email" (below) actually reaches the business —
    // see src/lib/email.ts.
    const ownerEmail = await getOrgOwnerEmail(org.id);
    const custs = await db
      .select({ id: customers.id, email: customers.email, businessName: customers.businessName })
      .from(customers)
      .where(and(eq(customers.organizationId, org.id), isNotNull(customers.email)));

    for (const c of custs) {
      if (!c.email) continue;
      const already = await db
        .select({ id: reminderLogs.id })
        .from(reminderLogs)
        .where(and(eq(reminderLogs.customerId, c.id), eq(reminderLogs.type, "LEDGER"), gte(reminderLogs.sentAt, monthStart)))
        .limit(1);
      if (already.length > 0) continue;

      result.customers += 1;
      const token = await ensurePortalToken(c.id);
      const statement = await loadPortalStatement(token);
      if (!statement || statement.totals.outstanding <= 0.01) {
        result.skipped += 1;
        continue; // nothing to tell them — no log row, so a balance later this month still gets one
      }

      const open = statement.invoices.filter((i) => i.outstanding > 0.01);
      const rows = open
        .map(
          (i) =>
            `<tr><td style="padding: 5px 8px; border-bottom: 1px solid #eef1f5;">${esc(i.invoiceNumber)}</td>
             <td style="padding: 5px 8px; border-bottom: 1px solid #eef1f5;">${new Date(i.dueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
             <td style="padding: 5px 8px; border-bottom: 1px solid #eef1f5; text-align: right;">${inr(i.outstanding)}</td>
             <td style="padding: 5px 8px; border-bottom: 1px solid #eef1f5; color: ${i.daysOverdue > 0 ? "#b91c1c" : "#52627a"};">${i.daysOverdue > 0 ? `${i.daysOverdue}d overdue` : "Due"}</td></tr>`
        )
        .join("");
      const monthLabel = now.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
      const subject = `Your account statement from ${org.name} — ${monthLabel}`;
      const html = `
        <div style="font-family: sans-serif; font-size: 14px; color: #10243a; max-width: 560px;">
          <p>Dear ${esc(statement.customer.contactPerson || c.businessName)},</p>
          <p>Here is your account statement with <strong>${esc(org.name)}</strong> as of ${now.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}.</p>
          <table style="border-collapse: separate; border-spacing: 8px 0; margin-left: -8px;"><tr>
            <td style="padding: 10px 12px; border: 1px solid #e5e9f0; border-radius: 8px;"><div style="font-size: 11px; color: #52627a; text-transform: uppercase;">Total outstanding</div><div style="font-size: 18px; font-weight: 700;">${inr(statement.totals.outstanding)}</div></td>
            <td style="padding: 10px 12px; border: 1px solid #e5e9f0; border-radius: 8px;"><div style="font-size: 11px; color: #52627a; text-transform: uppercase;">Overdue</div><div style="font-size: 18px; font-weight: 700; color: ${statement.totals.overdue > 0 ? "#b91c1c" : "#10243a"};">${inr(statement.totals.overdue)}</div></td>
          </tr></table>
          <table style="border-collapse: collapse; width: 100%; font-size: 13px; margin-top: 14px;">
            <tr style="color: #52627a; font-size: 11px; text-transform: uppercase;"><th style="text-align: left; padding: 4px 8px;">Invoice</th><th style="text-align: left; padding: 4px 8px;">Due</th><th style="text-align: right; padding: 4px 8px;">Outstanding</th><th style="text-align: left; padding: 4px 8px;">Status</th></tr>
            ${rows}
          </table>
          <p style="margin: 18px 0 0;"><a href="${portalUrl(token)}" style="display: inline-block; background: #1d4ed8; color: #fff; text-decoration: none; padding: 9px 14px; border-radius: 8px; font-size: 13px; font-weight: 600;">View live statement &amp; report a payment</a></p>
          <p style="color: #52627a; font-size: 13px;">If any of this looks wrong, or you've already paid, reply to this email or use the link above to let us know.</p>
          <p style="margin-top: 16px;">Regards,<br/>${esc(org.name)}</p>
        </div>`;

      const sendResult = emailConfigured()
        ? await sendEmail({ to: c.email, subject, html, from: fromWithName(org.name), replyTo: ownerEmail ?? undefined })
        : { ok: false, error: "RESEND_API_KEY is not set." };
      if (sendResult.ok) result.sent += 1;
      else result.failed += 1;

      await db.insert(reminderLogs).values({
        organizationId: org.id,
        invoiceId: null,
        customerId: c.id,
        type: "LEDGER",
        daysOffset: 0,
        status: sendResult.ok ? "SENT" : "FAILED",
        recipientEmail: c.email,
        errorMessage: sendResult.ok ? null : sendResult.error ?? "Unknown error",
      });
    }
  }

  return result;
}
