import { NextRequest, NextResponse } from "next/server";
import { runReminderSweep } from "@/lib/reminder-engine";
import { runOwnerDigests } from "@/lib/digest";
import { runPromiseToPayAlerts } from "@/lib/promise-alerts";
import { runLedgerAutoshare } from "@/lib/ledger-share";
import { retryDueDeliveries } from "@/lib/webhooks";
import { sweepExpiredAdminGrants } from "@/lib/admin";

export const dynamic = "force-dynamic";

// Triggered daily by Vercel Cron (see vercel.json). Vercel automatically
// sends `Authorization: Bearer <CRON_SECRET>` on scheduled invocations when
// the CRON_SECRET env var is set on the project — we check it here so this
// endpoint can't be triggered by anyone who finds the URL.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const result = await runReminderSweep();
    // Expires lapsed Super Admin grants/support sessions and records it to
    // admin_audit_logs — the limits/sessions themselves already stop having
    // effect the instant they lapse (checked live on every read), so this
    // is only about writing the audit record the spec asks for.
    const adminSweep = await sweepExpiredAdminGrants();
    // Owner digests run after the customer reminders so "reminders sent
    // today" is already reflected in the numbers. Opt-in per org; a failed
    // send is logged and never fails the whole cron.
    const digests = await runOwnerDigests();
    // Broken promise-to-pay dates → one alert each to the assignee + managers.
    const promiseAlerts = await runPromiseToPayAlerts();
    // Monthly ledger statements to customers (only on each org's chosen day).
    const ledgerShare = await runLedgerAutoshare();
    // Webhook deliveries that failed earlier and have come due again. A
    // receiver that was down for an hour should still get its events.
    const webhookRetries = await retryDueDeliveries();
    return NextResponse.json({ ok: true, ...result, adminSweep, digests, promiseAlerts, ledgerShare, webhookRetries });
  } catch (err) {
    console.error("[cron/reminders] sweep failed:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 }
    );
  }
}
