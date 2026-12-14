import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customers, invoices, organizations, reminderLogs } from "@/db/schema";
import { and, eq, inArray, asc } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { sendEmail, emailConfigured, fromWithName, getOrgOwnerEmail } from "@/lib/email";
import { buildReminderEmail } from "@/lib/reminder-engine";
import { requireFeature } from "@/lib/subscription";

// Manual "Send reminder now" — a one-off nudge for a single customer,
// triggered from the Collections Worklist, independent of the daily
// milestone-based cron (src/lib/reminder-engine.ts). Logged with type
// MANUAL so it never interferes with the cron's once-per-milestone
// idempotency check.
//
// Still respects the organization's remindersEmailEnabled toggle: if an
// owner has turned reminders off (e.g. because the data in the system
// isn't real customers yet), a manual button in the UI must not be a
// backdoor around that — it fails the same way the daily sweep would.
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);
    await requireFeature(user.organizationId, "COLLECTIONS_WORKLIST");

    const body = await req.json();
    const customerId = String(body.customerId ?? "").trim();
    if (!customerId) throw new ValidationError("customerId is required.");

    const [customer] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.id, customerId), eq(customers.organizationId, user.organizationId)))
      .limit(1);
    if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

    const [org] = await db
      .select({ name: organizations.name, remindersEmailEnabled: organizations.remindersEmailEnabled })
      .from(organizations)
      .where(eq(organizations.id, user.organizationId))
      .limit(1);
    if (org && !org.remindersEmailEnabled) {
      return NextResponse.json(
        { ok: false, error: "Email reminders are turned off for this organization (see Dashboard → Reminders)." },
        { status: 409 }
      );
    }

    // Pick the single most urgent open invoice: the most-overdue one if any
    // are overdue, otherwise the soonest-due one.
    const openInvoices = await db
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.customerId, customerId),
          inArray(invoices.status, ["UNPAID", "PARTIALLY_PAID", "OVERDUE"])
        )
      )
      .orderBy(asc(invoices.dueDate));
    if (openInvoices.length === 0) {
      throw new ValidationError("This customer has no open invoices to remind them about.");
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const withDiff = openInvoices.map((inv) => {
      const due = new Date(inv.dueDate);
      due.setHours(0, 0, 0, 0);
      const diff = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      return { inv, due, diff };
    });
    // Most overdue first (most negative diff); if none overdue, soonest due.
    withDiff.sort((a, b) => a.diff - b.diff);
    const target = withDiff[0];

    if (!customer.email) {
      await db.insert(reminderLogs).values({
        organizationId: user.organizationId,
        invoiceId: target.inv.id,
        customerId: customer.id,
        type: "MANUAL",
        daysOffset: Math.abs(target.diff),
        status: "SKIPPED",
        errorMessage: "Customer has no email address on file.",
      });
      return NextResponse.json({ ok: false, error: "Customer has no email address on file." }, { status: 400 });
    }

    const type = target.diff < 0 ? "OVERDUE" : "UPCOMING";
    const daysOffset = Math.abs(target.diff);
    const subject =
      type === "OVERDUE"
        ? `Overdue ${daysOffset} day${daysOffset === 1 ? "" : "s"}: Invoice ${target.inv.invoiceNumber}`
        : daysOffset === 0
          ? `Payment due today: Invoice ${target.inv.invoiceNumber}`
          : `Payment due in ${daysOffset} day${daysOffset === 1 ? "" : "s"}: Invoice ${target.inv.invoiceNumber}`;

    const html = buildReminderEmail({
      orgName: org?.name ?? "DuesPilot",
      customerName: customer.businessName,
      invoiceNumber: target.inv.invoiceNumber,
      amount: target.inv.amount,
      dueDate: target.due,
      type,
      daysOffset,
    });

    // So the customer's reply lands with the business itself — see
    // src/lib/email.ts — rather than DuesPilot's own sending address.
    const ownerEmail = await getOrgOwnerEmail(user.organizationId);
    const sendResult = emailConfigured()
      ? await sendEmail({
          to: customer.email,
          subject,
          html,
          from: fromWithName(org?.name ?? "DuesPilot"),
          replyTo: ownerEmail ?? undefined,
        })
      : { ok: false, error: "RESEND_API_KEY is not set." };

    await db.insert(reminderLogs).values({
      organizationId: user.organizationId,
      invoiceId: target.inv.id,
      customerId: customer.id,
      type: "MANUAL",
      daysOffset,
      status: sendResult.ok ? "SENT" : "FAILED",
      recipientEmail: customer.email,
      errorMessage: sendResult.ok ? null : sendResult.error ?? "Unknown error",
    });

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "reminder.send_manual",
      entityType: "Customer",
      entityId: customer.id,
      detail: `Invoice ${target.inv.invoiceNumber} — ${sendResult.ok ? "sent" : `failed: ${sendResult.error}`}`,
    });

    if (!sendResult.ok) {
      return NextResponse.json({ ok: false, error: sendResult.error }, { status: 502 });
    }
    return NextResponse.json({ ok: true, invoiceNumber: target.inv.invoiceNumber });
  } catch (err) {
    return errorResponse(err);
  }
}
