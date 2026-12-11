"use client";

import { useEffect, useState } from "react";
import { Loader2, AlertTriangle, CheckCircle2, XCircle, MinusCircle } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { api, ApiError, type ReminderSettings, type ReminderLogRow } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";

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
        <CardHeader><h2 className="font-semibold text-ink">Reminder Activity</h2></CardHeader>
        <CardBody>
          {logs.length === 0 && !loading && (
            <p className="text-sm text-ink-soft">
              No reminders have fired yet — they only trigger when an invoice actually crosses one of the day
              milestones above, so this fills in as real invoices become due.
            </p>
          )}
          {logs.length > 0 && (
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
                  {logs.map((l) => (
                    <tr key={l.id} className="border-b border-border last:border-0">
                      <td className="py-2 pr-4 font-medium text-ink">{l.invoiceNumber}</td>
                      <td className="py-2 pr-4 text-ink-soft">{l.customerName}</td>
                      <td className="py-2 pr-4 text-ink-soft">
                        {l.type === "UPCOMING" ? `Due in ${l.daysOffset}d` : `${l.daysOffset}d overdue`}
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
