"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, AlertTriangle, CheckCircle2, XCircle, MinusCircle, Download } from "lucide-react";
import { downloadCsv } from "@/lib/csv";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { api, ApiError, type ReminderSettings, type ReminderLogRow } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";

function milestoneLabel(l: ReminderLogRow): string {
  if (l.type === "LEDGER") return "Monthly statement";
  if (l.type === "MANUAL") return "Manual";
  return l.type === "UPCOMING" ? `Due in ${l.daysOffset}d` : `${l.daysOffset}d overdue`;
}

const CAN_MANAGE = ["OWNER", "ADMIN"];

const STATUS_BADGE: Record<ReminderLogRow["status"], { tone: "success" | "error" | "neutral"; label: string; icon: React.ReactNode }> = {
  SENT: { tone: "success", label: "Sent", icon: <CheckCircle2 className="h-3 w-3" /> },
  FAILED: { tone: "error", label: "Failed", icon: <XCircle className="h-3 w-3" /> },
  SKIPPED: { tone: "neutral", label: "Skipped", icon: <MinusCircle className="h-3 w-3" /> },
};

export default function RemindersPage() {
  const session = useSession();
  const canManage = CAN_MANAGE.includes(session.role);

  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [emailConnected, setEmailConnected] = useState<boolean | null>(null);
  const [logs, setLogs] = useState<ReminderLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Local editable copies so typing doesn't PATCH on every keystroke.
  const [upcomingDays, setUpcomingDays] = useState("3");
  const [overdueDays, setOverdueDays] = useState("3,7,15,30");

  // Reminder rules (local copies, saved with their own button)
  const [skipPartPaid, setSkipPartPaid] = useState(false);
  const [coolingDays, setCoolingDays] = useState("0");
  const [badDebtDays, setBadDebtDays] = useState("0");
  const [savingRules, setSavingRules] = useState(false);
  const [rulesSaved, setRulesSaved] = useState(false);
  const [rulesError, setRulesError] = useState<string | null>(null);

  // WhatsApp test send
  const [testPhone, setTestPhone] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ tone: "ok" | "warn" | "bad"; message: string } | null>(null);

  // Activity log filters
  const [statusFilter, setStatusFilter] = useState<"ALL" | ReminderLogRow["status"]>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | ReminderLogRow["type"]>("ALL");

  function load() {
    setLoading(true);
    Promise.all([
      api.get<ReminderSettings>("/api/org/reminder-settings"),
      api.get<{ email: boolean }>("/api/org/integrations"),
      api.get<ReminderLogRow[]>("/api/reminders/logs"),
    ])
      .then(([s, integ, l]) => {
        setSettings(s);
        setUpcomingDays(String(s.reminderUpcomingDays));
        setOverdueDays(s.reminderOverdueDays);
        setSkipPartPaid(s.reminderSkipPartPaid);
        setCoolingDays(String(s.reminderSkipIfPaidWithinDays));
        setBadDebtDays(String(s.reminderBadDebtAfterDays));
        setEmailConnected(integ.email);
        setLogs(l);
      })
      .finally(() => setLoading(false));
  }
  useEffect(load, []);

  async function toggleEnabled() {
    if (!settings) return;
    const next = !settings.remindersEmailEnabled;
    setSettings({ ...settings, remindersEmailEnabled: next });
    try {
      await api.patch("/api/org/reminder-settings", { remindersEmailEnabled: next });
    } catch {
      setSettings({ ...settings, remindersEmailEnabled: !next }); // revert
    }
  }

  async function sendTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.post<{ ok: boolean; error?: string; note?: string; templateApproved?: boolean }>(
        "/api/org/whatsapp-test",
        { phone: testPhone }
      );
      setTestResult(
        res.ok
          ? {
              // A message that only went out as hello_world is not a pass:
              // the connection works but no real reminder can send yet.
              tone: res.templateApproved === false ? "warn" : "ok",
              message: res.note ?? "Meta accepted the message.",
            }
          : { tone: "bad", message: res.error ?? "Send failed." }
      );
    } catch (err) {
      setTestResult({ tone: "bad", message: err instanceof ApiError ? err.message : "Send failed." });
    } finally {
      setTesting(false);
    }
  }

  async function saveSchedule(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const updated = await api.patch<ReminderSettings>("/api/org/reminder-settings", {
        reminderUpcomingDays: Number(upcomingDays),
        reminderOverdueDays: overdueDays,
      });
      setSettings(updated);
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save schedule.");
    } finally {
      setSaving(false);
    }
  }

  async function saveRules(e: React.FormEvent) {
    e.preventDefault();
    setSavingRules(true);
    setRulesSaved(false);
    setRulesError(null);
    try {
      const updated = await api.patch<ReminderSettings>("/api/org/reminder-settings", {
        reminderSkipPartPaid: skipPartPaid,
        reminderSkipIfPaidWithinDays: Number(coolingDays),
        reminderBadDebtAfterDays: Number(badDebtDays),
      });
      setSettings(updated);
      setRulesSaved(true);
    } catch (err) {
      setRulesError(err instanceof ApiError ? err.message : "Could not save rules.");
    } finally {
      setSavingRules(false);
    }
  }

  async function saveLedgerDay(day: number) {
    if (!settings) return;
    const prev = settings.ledgerAutoshareDay;
    setSettings({ ...settings, ledgerAutoshareDay: day });
    try {
      await api.patch("/api/org/reminder-settings", { ledgerAutoshareDay: day });
    } catch {
      setSettings({ ...settings, ledgerAutoshareDay: prev });
    }
  }

  async function toggleDigest(
    key:
      | "digestDailyEnabled"
      | "digestWeeklyEnabled"
      | "ledgerAutoshareEnabled"
      | "remindersWhatsappEnabled"
      | "whatsappFallbackToEmail"
  ) {
    if (!settings) return;
    const next = !settings[key];
    setSettings({ ...settings, [key]: next });
    try {
      await api.patch("/api/org/reminder-settings", { [key]: next });
    } catch {
      setSettings({ ...settings, [key]: !next }); // revert
    }
  }

  const filteredLogs = useMemo(
    () =>
      logs.filter(
        (l) => (statusFilter === "ALL" || l.status === statusFilter) && (typeFilter === "ALL" || l.type === typeFilter)
      ),
    [logs, statusFilter, typeFilter]
  );

  function exportCsv() {
    downloadCsv(
      `reminder-activity-${new Date().toISOString().slice(0, 10)}.csv`,
      filteredLogs.map((l) => ({
        "Sent at": new Date(l.sentAt).toLocaleString("en-IN"),
        Invoice: l.invoiceNumber ?? "—",
        Customer: l.customerName,
        Milestone: milestoneLabel(l),
        Channel: l.channel,
        Status: l.status,
        Recipient: l.recipientEmail ?? "",
        Note: l.errorMessage ?? "",
      }))
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex items-center justify-between">
          <h2 className="font-semibold text-ink">Automated Email Reminders</h2>
          {settings && (
            <button onClick={canManage ? toggleEnabled : undefined} disabled={!canManage}>
              <Badge tone={settings.remindersEmailEnabled ? "success" : "neutral"}>
                {settings.remindersEmailEnabled ? "Enabled" : "Disabled"}
              </Badge>
            </button>
          )}
        </CardHeader>
        <CardBody className="space-y-4">
          {loading && <Loader2 className="h-5 w-5 animate-spin text-ink-soft" />}
          {!loading && (
            <>
              <p className="text-sm text-ink-soft">
                A daily job checks every unpaid invoice and emails the customer when it&rsquo;s coming due, and again
                at each overdue milestone below. Every attempt is logged in the activity table — sent, failed, or
                skipped — so nothing here is silently pretending to work.
              </p>

              {emailConnected === false && (
                <div className="flex gap-2 rounded-lg bg-amber-50 p-3 text-xs text-warning">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>No email provider configured (RESEND_API_KEY). Reminders will log as &ldquo;Failed&rdquo; until one is set up in Settings.</span>
                </div>
              )}
              {emailConnected === true && (
                <div className="flex gap-2 rounded-lg bg-amber-50 p-3 text-xs text-warning">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Resend is connected, but on its free tier the shared sender can only deliver to the email address
                    your Resend account itself is verified with &mdash; not to your actual customers &mdash; until you
                    verify your own sending domain. Until then, expect customer-facing sends below to show
                    &ldquo;Failed&rdquo; with Resend&rsquo;s rejection reason. Once a domain is verified and
                    <code className="mx-1 rounded bg-surface px-1 py-0.5 font-mono">EMAIL_FROM</code>
                    is updated, the same job starts reaching customers with no code changes.
                  </span>
                </div>
              )}

              <form onSubmit={saveSchedule} className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="font-medium text-ink">Days before due date</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={upcomingDays}
                    disabled={!canManage}
                    onChange={(e) => { setUpcomingDays(e.target.value); setSaved(false); }}
                    className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm disabled:bg-bg disabled:text-ink-soft"
                  />
                  <span className="mt-1 block text-xs text-ink-soft">Send one upfront reminder this many days before an invoice is due.</span>
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-ink">Overdue milestones (days)</span>
                  <input
                    value={overdueDays}
                    disabled={!canManage}
                    onChange={(e) => { setOverdueDays(e.target.value); setSaved(false); }}
                    placeholder="3,7,15,30"
                    className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm disabled:bg-bg disabled:text-ink-soft"
                  />
                  <span className="mt-1 block text-xs text-ink-soft">Comma-separated. A follow-up fires once at each day count past the due date.</span>
                </label>
                {canManage && (
                  <div className="sm:col-span-2">
                    <Button type="submit" size="sm" disabled={saving}>
                      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save schedule"}
                    </Button>
                    {saved && <span className="ml-3 text-xs text-success">Saved.</span>}
                    {error && <span className="ml-3 text-xs text-error">{error}</span>}
                  </div>
                )}
              </form>
            </>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Reminder Rules</h2></CardHeader>
        <CardBody className="space-y-4">
          <p className="text-sm text-ink-soft">
            Decide who gets chased and when the chasing stops. Anything skipped by a rule still shows in the
            activity log below as &ldquo;Skipped&rdquo; with the reason, so you can always see why a customer
            wasn&rsquo;t contacted.
          </p>
          <form onSubmit={saveRules} className="space-y-4">
            <label className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
              <span>
                <span className="block text-sm font-medium text-ink">Don&rsquo;t remind on part payment</span>
                <span className="block text-xs text-ink-soft">Skip invoices that already have a partial payment recorded &mdash; the customer is clearly engaged.</span>
              </span>
              <input
                type="checkbox"
                checked={skipPartPaid}
                disabled={!canManage}
                onChange={(e) => { setSkipPartPaid(e.target.checked); setRulesSaved(false); }}
                className="mt-1 h-4 w-4 accent-blue"
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="font-medium text-ink">Cooling period after a payment (days)</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={coolingDays}
                  disabled={!canManage}
                  onChange={(e) => { setCoolingDays(e.target.value); setRulesSaved(false); }}
                  className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm disabled:bg-bg disabled:text-ink-soft"
                />
                <span className="mt-1 block text-xs text-ink-soft">No reminders to a customer who paid anything in the last N days. 0 = off.</span>
              </label>
              <label className="block text-sm">
                <span className="font-medium text-ink">Stop reminding after (days overdue)</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={badDebtDays}
                  disabled={!canManage}
                  onChange={(e) => { setBadDebtDays(e.target.value); setRulesSaved(false); }}
                  className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm disabled:bg-bg disabled:text-ink-soft"
                />
                <span className="mt-1 block text-xs text-ink-soft">Past this, it&rsquo;s a bad-debt / legal matter, not a nudge. 0 = keep reminding.</span>
              </label>
            </div>
            {canManage && (
              <div>
                <Button type="submit" size="sm" disabled={savingRules}>
                  {savingRules ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save rules"}
                </Button>
                {rulesSaved && <span className="ml-3 text-xs text-success">Saved.</span>}
                {rulesError && <span className="ml-3 text-xs text-error">{rulesError}</span>}
              </div>
            )}
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">WhatsApp Reminders</h2></CardHeader>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-xl">
              <p className="text-sm font-medium text-ink">Send reminders on WhatsApp</p>
              <p className="text-xs text-ink-soft">
                Reminders go to the customer&rsquo;s mobile number instead of their inbox. Customers without a
                usable mobile still get an email, so nobody stops being chased.
              </p>
            </div>
            <button
              type="button"
              onClick={canManage ? () => toggleDigest("remindersWhatsappEnabled") : undefined}
              disabled={!canManage || !settings}
              aria-pressed={settings?.remindersWhatsappEnabled ?? false}
              aria-label="Send reminders on WhatsApp"
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${settings?.remindersWhatsappEnabled ? "bg-blue" : "bg-border"}`}
            >
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${settings?.remindersWhatsappEnabled ? "translate-x-5" : "translate-x-0.5"}`} />
            </button>
          </div>

          {settings?.remindersWhatsappEnabled && (
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
              <div className="max-w-xl">
                <p className="text-sm font-medium text-ink">Fall back to email when WhatsApp fails</p>
                <p className="text-xs text-ink-soft">
                  If a WhatsApp message is rejected, send the same reminder by email instead. Turn this off to
                  keep WhatsApp customers on WhatsApp only — a failed send is then recorded as failed.
                </p>
              </div>
              <button
                type="button"
                onClick={canManage ? () => toggleDigest("whatsappFallbackToEmail") : undefined}
                disabled={!canManage || !settings}
                aria-pressed={settings?.whatsappFallbackToEmail ?? false}
                aria-label="Fall back to email when WhatsApp fails"
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${settings?.whatsappFallbackToEmail ? "bg-blue" : "bg-border"}`}
              >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${settings?.whatsappFallbackToEmail ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
            </div>
          )}

          {settings && settings.whatsappConfigured === false && (
            <div className="rounded-lg border border-warning/40 bg-amber-50 p-3 text-xs text-ink">
              <p className="font-semibold">Not connected yet — nothing will send on WhatsApp.</p>
              <p className="mt-1 text-ink-soft">
                {settings.whatsappSetupHint ?? "WhatsApp credentials are not set on this deployment."} Until they
                are, this switch changes nothing and reminders keep going by email.
              </p>
              <p className="mt-3 font-semibold">To try it without verifying a business:</p>
              <ol className="mt-1 list-decimal space-y-1 pl-4 text-ink-soft">
                <li>
                  At developers.facebook.com create an app and add the WhatsApp product. Meta gives you a free
                  test number straight away — no business verification, no card.
                </li>
                <li>
                  On the API Setup page, add your own mobile under &ldquo;To&rdquo; as a test recipient. The test
                  number only delivers to numbers on that list, up to five of them.
                </li>
                <li>
                  Copy the <span className="font-mono">Phone number ID</span> and the temporary access token into{" "}
                  <span className="font-mono">WHATSAPP_PHONE_NUMBER_ID</span> and{" "}
                  <span className="font-mono">WHATSAPP_ACCESS_TOKEN</span>, then redeploy.
                </li>
                <li>Come back here and use the test button that appears.</li>
              </ol>
              <p className="mt-2 text-ink-soft">
                The test token lasts about a day and the test number is a US one, so this proves the plumbing
                rather than being something to send customers. Real sending needs your own number, business
                verification and approved templates.
              </p>
            </div>
          )}

          {settings?.whatsappConfigured && canManage && (
            <div className="border-t border-border pt-4">
              <p className="text-sm font-medium text-ink">Send yourself a test</p>
              <p className="mb-2 text-xs text-ink-soft">
                Proves the token, the number and the template approval all work — before any customer is messaged.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  inputMode="numeric"
                  aria-label="Mobile number for the test message"
                  className="w-48 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                />
                <Button variant="outline" onClick={sendTest} disabled={testing || !testPhone.trim()}>
                  {testing ? "Sending…" : "Send test"}
                </Button>
                {testResult && (
                  <span
                    className={`text-xs ${
                      testResult.tone === "ok" ? "text-success" : testResult.tone === "warn" ? "text-warning" : "text-error"
                    }`}
                  >
                    {testResult.message}
                  </span>
                )}
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Monthly Statement to Customers</h2></CardHeader>
        <CardBody>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-xl">
              <p className="text-sm font-medium text-ink">Auto-share ledger statements</p>
              <p className="text-xs text-ink-soft">
                Once a month, every customer with an email and an open balance gets their statement — open
                invoices, what&rsquo;s overdue, and a link to their self-service page where they can report a
                payment. Shows up in the activity log below as &ldquo;Monthly statement&rdquo;.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-ink-soft">
                On day
                <select
                  value={settings?.ledgerAutoshareDay ?? 2}
                  disabled={!canManage || !settings}
                  onChange={(e) => saveLedgerDay(Number(e.target.value))}
                  className="rounded-lg border border-border bg-surface px-2 py-1 text-sm text-ink"
                >
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                of each month
              </label>
              <button
                type="button"
                onClick={canManage ? () => toggleDigest("ledgerAutoshareEnabled") : undefined}
                disabled={!canManage || !settings}
                aria-pressed={settings?.ledgerAutoshareEnabled ?? false}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${settings?.ledgerAutoshareEnabled ? "bg-blue" : "bg-border"}`}
              >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${settings?.ledgerAutoshareEnabled ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">My Reports (owner digest)</h2></CardHeader>
        <CardBody className="space-y-1">
          <p className="mb-3 text-sm text-ink-soft">
            Summaries delivered to <em>you</em>, not to your customers. Emailed to every owner and admin of this
            organisation by the same daily job, using live numbers from your invoices and payments.
          </p>
          {(
            [
              { key: "digestDailyEnabled", label: "Daily digest", desc: "Every morning: yesterday's collections, what became overdue, what's due in the next 7 days, top overdue customers." },
              { key: "digestWeeklyEnabled", label: "Weekly digest", desc: "Monday morning: the past week's collections plus a full ageing breakdown." },
            ] as const
          ).map((d) => (
            <div key={d.key} className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-0">
              <div>
                <p className="text-sm font-medium text-ink">{d.label}</p>
                <p className="text-xs text-ink-soft">{d.desc}</p>
              </div>
              <button
                type="button"
                onClick={canManage ? () => toggleDigest(d.key) : undefined}
                disabled={!canManage || !settings}
                aria-pressed={settings?.[d.key] ?? false}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${settings?.[d.key] ? "bg-blue" : "bg-border"}`}
              >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${settings?.[d.key] ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
            </div>
          ))}
          {emailConnected === true && (
            <p className="pt-2 text-xs text-ink-soft">
              Delivery uses the same Resend sender as customer reminders &mdash; on the free tier only the Resend
              account&rsquo;s own verified address receives mail until a sending domain is verified.
            </p>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-ink">Reminder Activity</h2>
          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
              aria-label="Filter by status"
            >
              <option value="ALL">All statuses</option>
              <option value="SENT">Sent</option>
              <option value="FAILED">Failed</option>
              <option value="SKIPPED">Skipped</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
              className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
              aria-label="Filter by milestone type"
            >
              <option value="ALL">All types</option>
              <option value="UPCOMING">Upcoming</option>
              <option value="LEDGER">Monthly statement</option>
              <option value="OVERDUE">Overdue</option>
            </select>
            <Button type="button" size="sm" variant="outline" onClick={exportCsv} disabled={filteredLogs.length === 0}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </div>
        </CardHeader>
        <CardBody>
          {logs.length === 0 && !loading && (
            <p className="text-sm text-ink-soft">
              No reminders have fired yet — they only trigger when an invoice actually crosses one of the day
              milestones above, so this fills in as real invoices become due.
            </p>
          )}
          {logs.length > 0 && filteredLogs.length === 0 && (
            <p className="text-sm text-ink-soft">No reminders match these filters.</p>
          )}
          {filteredLogs.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wide text-ink-soft">
                    <th className="py-2 pr-4">Invoice</th>
                    <th className="py-2 pr-4">Customer</th>
                    <th className="py-2 pr-4">Milestone</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">When</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.map((l) => (
                    <tr key={l.id} className="border-b border-border last:border-0">
                      <td className="py-2 pr-4 font-medium text-ink">{l.invoiceNumber ?? <span className="text-ink-soft">Statement</span>}</td>
                      <td className="py-2 pr-4 text-ink-soft">{l.customerName}</td>
                      <td className="py-2 pr-4 text-ink-soft">
                        {milestoneLabel(l)}
                      </td>
                      <td className="py-2 pr-4">
                        <Badge tone={STATUS_BADGE[l.status].tone}>
                          {STATUS_BADGE[l.status].icon} {STATUS_BADGE[l.status].label}
                        </Badge>
                        {l.errorMessage && (
                          <p className="mt-1 max-w-sm truncate text-xs text-ink-soft" title={l.errorMessage}>
                            {l.errorMessage}
                          </p>
                        )}
                      </td>
                      <td className="py-2 pr-4 whitespace-nowrap text-ink-soft">
                        {new Date(l.sentAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
