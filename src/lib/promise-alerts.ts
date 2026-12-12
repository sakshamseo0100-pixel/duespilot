// Promise-to-pay alerts — run daily by /api/cron/reminders.
//
// A follow-up in PROMISE_TO_PAY with a promised date that has passed, whose
// invoice still has money outstanding, is a broken promise. The assigned
// user (and, so it never falls through the cracks, the org's managers) get
// one in-app notification. follow_ups.promise_alert_sent_at makes it
// exactly one — the cron can run as often as it likes.

import { db } from "@/db";
import { followUps, invoices, customers, users } from "@/db/schema";
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { notify, notifyOrgManagers } from "@/lib/notifications";

export type PromiseAlertResult = { checked: number; alerted: number };

export async function runPromiseToPayAlerts(now = new Date()): Promise<PromiseAlertResult> {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const rows = await db
    .select({
      id: followUps.id,
      organizationId: followUps.organizationId,
      customerId: followUps.customerId,
      invoiceId: followUps.invoiceId,
      assignedToId: followUps.assignedToId,
      promiseToPayDate: followUps.promiseToPayDate,
      customerName: customers.businessName,
      invoiceNumber: invoices.invoiceNumber,
      invoiceAmount: invoices.amount,
      invoiceStatus: invoices.status,
      paid: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = ${invoices.id}), 0)`,
    })
    .from(followUps)
    .innerJoin(customers, eq(customers.id, followUps.customerId))
    .leftJoin(invoices, eq(invoices.id, followUps.invoiceId))
    .where(
      and(
        eq(followUps.status, "PROMISE_TO_PAY"),
        isNull(followUps.promiseAlertSentAt),
        lt(followUps.promiseToPayDate, startOfToday)
      )
    );

  const result: PromiseAlertResult = { checked: rows.length, alerted: 0 };

  for (const r of rows) {
    // If the invoice got settled in the meantime, the promise was kept —
    // mark it so we don't re-check it every day, but don't alert.
    const outstanding = r.invoiceId ? Math.max(0, (r.invoiceAmount ?? 0) - Number(r.paid ?? 0)) : null;
    if (r.invoiceId && (outstanding === null || outstanding <= 0.01 || r.invoiceStatus === "PAID" || r.invoiceStatus === "CANCELLED")) {
      await db.update(followUps).set({ promiseAlertSentAt: now }).where(eq(followUps.id, r.id));
      continue;
    }

    const promised = r.promiseToPayDate!.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    const amountStr =
      outstanding !== null
        ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(outstanding)
        : null;
    const title = `${r.customerName} missed their promised payment date`;
    const body = `Promised to pay by ${promised}${r.invoiceNumber ? ` on invoice ${r.invoiceNumber}` : ""}${amountStr ? ` (${amountStr} still outstanding)` : ""}. Follow up today.`;
    const link = `/dashboard/followups`;

    if (r.assignedToId) {
      const [assignee] = await db.select({ active: users.active }).from(users).where(eq(users.id, r.assignedToId)).limit(1);
      if (assignee?.active) {
        await notify({
          organizationId: r.organizationId,
          userId: r.assignedToId,
          type: "FOLLOWUP",
          title,
          body,
          link,
          entityType: "FollowUp",
          entityId: r.id,
        });
      }
    }
    await notifyOrgManagers({
      organizationId: r.organizationId,
      type: "FOLLOWUP",
      title,
      body,
      link,
      entityType: "FollowUp",
      entityId: r.id,
    });

    await db.update(followUps).set({ promiseAlertSentAt: now }).where(eq(followUps.id, r.id));
    result.alerted += 1;
  }

  return result;
}
