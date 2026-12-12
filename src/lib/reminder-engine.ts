// Core logic for the daily automated invoice reminder job. Called by
// /api/cron/reminders (Vercel Cron, see vercel.json). Kept separate from the
// route handler so it can also be invoked from a one-off script if needed.
//
// How a milestone works: for every open invoice we compute how many days
// until/past its due date. If that number matches the organization's
// configured "upcoming" days-before-due, or one of its "overdue" day
// milestones, a reminder fires for that (invoice, type, daysOffset) pair —
// and only once ever, enforced by checking reminderLogs before sending.
//
// IMPORTANT — this does not pretend to reach every customer today. Resend's
// shared "onboarding@resend.dev" sender can only deliver to the email
// address the Resend account itself is verified with until a custom sending
// domain is verified (see src/lib/email.ts). Until then, every attempt here
// to a real customer address will record status "FAILED" with Resend's
// rejection reason in reminderLogs — visible on /dashboard/reminders, never
// swallowed. Once RESEND_API_KEY's domain is verified and EMAIL_FROM is
// updated, the exact same code starts actually reaching customers with no
// further changes needed.

import { db } from "@/db";
import { organizations, invoices, customers, reminderLogs, payments } from "@/db/schema";
import { and, eq, inArray, gte } from "drizzle-orm";
import { sendEmail, emailConfigured } from "@/lib/email";
import { ensurePortalToken, portalUrl } from "@/lib/portal";

type Milestone = { type: "UPCOMING" | "OVERDUE"; daysOffset: number };

function dayDiff(dueDate: Date, today: Date): number {
  const ms = dueDate.getTime() - today.getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

function parseOverdueDays(csv: string): number[] {
  return csv
    .split(",")
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
}

export type ReminderRunResult = {
  organizationsProcessed: number;
  invoicesEvaluated: number;
  sent: number;
  failed: number;
  skipped: number;
};

export async function runReminderSweep(): Promise<ReminderRunResult> {
  const result: ReminderRunResult = {
    organizationsProcessed: 0,
    invoicesEvaluated: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
  };

  const orgs = await db
    .select()
    .from(organizations)
    .where(eq(organizations.remindersEmailEnabled, true));

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (const org of orgs) {
    result.organizationsProcessed += 1;
    const overdueMilestones = parseOverdueDays(org.reminderOverdueDays);

    // Cooling period rule: customers who paid anything in the last N days
    // are left alone this run. One query per org, not per invoice.
    const recentlyPaidCustomerIds = new Set<string>();
    if (org.reminderSkipIfPaidWithinDays > 0) {
      const since = new Date(today);
      since.setDate(since.getDate() - org.reminderSkipIfPaidWithinDays);
      const recent = await db
        .select({ customerId: payments.customerId })
        .from(payments)
        .where(and(eq(payments.organizationId, org.id), gte(payments.paymentDate, since)));
      for (const r of recent) recentlyPaidCustomerIds.add(r.customerId);
    }

    const openInvoices = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        dueDate: invoices.dueDate,
        amount: invoices.amount,
        status: invoices.status,
        customerId: invoices.customerId,
        customerName: customers.businessName,
        customerEmail: customers.email,
      })
      .from(invoices)
      .innerJoin(customers, eq(invoices.customerId, customers.id))
      .where(
        and(
          eq(invoices.organizationId, org.id),
          inArray(invoices.status, ["UNPAID", "PARTIALLY_PAID", "OVERDUE"])
        )
      );

    for (const inv of openInvoices) {
      result.invoicesEvaluated += 1;
      const due = new Date(inv.dueDate);
      due.setHours(0, 0, 0, 0);
      const diff = dayDiff(due, today); // positive = days until due, negative = days overdue

      let milestone: Milestone | null = null;
      if (diff === org.reminderUpcomingDays) {
        milestone = { type: "UPCOMING", daysOffset: org.reminderUpcomingDays };
      } else if (diff < 0 && overdueMilestones.includes(-diff)) {
        milestone = { type: "OVERDUE", daysOffset: -diff };
      }
      if (!milestone) continue;

      const already = await db
        .select({ id: reminderLogs.id })
        .from(reminderLogs)
        .where(
          and(
            eq(reminderLogs.invoiceId, inv.id),
            eq(reminderLogs.type, milestone.type),
            eq(reminderLogs.daysOffset, milestone.daysOffset)
          )
        )
        .limit(1);
      if (already.length > 0) continue; // already handled this exact milestone

      // Reminder rules. Each one records a SKIPPED row with the reason so the
      // activity log shows *why* a customer wasn't chased, rather than the
      // reminder silently never existing.
      let skipReason: string | null = null;
      if (org.reminderSkipPartPaid && inv.status === "PARTIALLY_PAID") {
        skipReason = "Rule: invoice has a part payment.";
      } else if (recentlyPaidCustomerIds.has(inv.customerId)) {
        skipReason = `Rule: customer paid within the last ${org.reminderSkipIfPaidWithinDays} day(s).`;
      } else if (
        milestone.type === "OVERDUE" &&
        org.reminderBadDebtAfterDays > 0 &&
        milestone.daysOffset > org.reminderBadDebtAfterDays
      ) {
        skipReason = `Rule: more than ${org.reminderBadDebtAfterDays} days overdue (treated as bad debt).`;
      }
      if (skipReason) {
        result.skipped += 1;
        await db.insert(reminderLogs).values({
          organizationId: org.id,
          invoiceId: inv.id,
          customerId: inv.customerId,
          type: milestone.type,
          daysOffset: milestone.daysOffset,
          status: "SKIPPED",
          errorMessage: skipReason,
        });
        continue;
      }

      if (!inv.customerEmail) {
        result.skipped += 1;
        await db.insert(reminderLogs).values({
          organizationId: org.id,
          invoiceId: inv.id,
          customerId: inv.customerId,
          type: milestone.type,
          daysOffset: milestone.daysOffset,
          status: "SKIPPED",
          errorMessage: "Customer has no email address on file.",
        });
        continue;
      }

      const subject =
        milestone.type === "UPCOMING"
          ? `Payment due in ${milestone.daysOffset} day${milestone.daysOffset === 1 ? "" : "s"}: Invoice ${inv.invoiceNumber}`
          : `Overdue ${milestone.daysOffset} day${milestone.daysOffset === 1 ? "" : "s"}: Invoice ${inv.invoiceNumber}`;

      const html = buildReminderEmail({
        orgName: org.name,
        customerName: inv.customerName,
        invoiceNumber: inv.invoiceNumber,
        amount: inv.amount,
        dueDate: due,
        type: milestone.type,
        daysOffset: milestone.daysOffset,
        portalUrl: portalUrl(await ensurePortalToken(inv.customerId)),
      });

      const sendResult = emailConfigured()
        ? await sendEmail({ to: inv.customerEmail, subject, html })
        : { ok: false, error: "RESEND_API_KEY is not set." };

      if (sendResult.ok) result.sent += 1;
      else result.failed += 1;

      await db.insert(reminderLogs).values({
        organizationId: org.id,
        invoiceId: inv.id,
        customerId: inv.customerId,
        type: milestone.type,
        daysOffset: milestone.daysOffset,
        status: sendResult.ok ? "SENT" : "FAILED",
        recipientEmail: inv.customerEmail,
        errorMessage: sendResult.ok ? null : sendResult.error ?? "Unknown error",
      });
    }
  }

  return result;
}

export function buildReminderEmail(p: {
  orgName: string;
  customerName: string;
  invoiceNumber: string;
  amount: number;
  dueDate: Date;
  type: "UPCOMING" | "OVERDUE";
  daysOffset: number;
  portalUrl?: string;
}): string {
  const amountStr = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(p.amount);
  const dueDateStr = p.dueDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const headline =
    p.type === "UPCOMING"
      ? `This is a reminder that payment for invoice ${esc(p.invoiceNumber)} is due in ${p.daysOffset} day${p.daysOffset === 1 ? "" : "s"}.`
      : `Invoice ${esc(p.invoiceNumber)} is now ${p.daysOffset} day${p.daysOffset === 1 ? "" : "s"} overdue. Please arrange payment at the earliest.`;

  return `
    <div style="font-family: sans-serif; font-size: 14px; color: #10243a; max-width: 480px;">
      <p>Dear ${esc(p.customerName)},</p>
      <p>${headline}</p>
      <table style="border-collapse: collapse; margin: 12px 0;">
        <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Invoice</td><td><strong>${esc(p.invoiceNumber)}</strong></td></tr>
        <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Amount</td><td>${amountStr}</td></tr>
        <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Due date</td><td>${dueDateStr}</td></tr>
      </table>
      ${p.portalUrl ? `<p><a href="${p.portalUrl}" style="display: inline-block; background: #1d4ed8; color: #fff; text-decoration: none; padding: 9px 14px; border-radius: 8px; font-size: 13px; font-weight: 600;">View your full statement</a><br/><span style="font-size: 12px; color: #52627a;">See every open invoice and let us know once you've paid — no login needed.</span></p>` : ""}
      <p style="color: #52627a;">If you have already made this payment, please disregard this message. For any questions, reply to this email or contact ${esc(p.orgName)} directly.</p>
      <p style="margin-top: 16px;">Regards,<br/>${esc(p.orgName)}</p>
    </div>
  `;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
