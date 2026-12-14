"use client";

import { useEffect, useState } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Loader2, CreditCard, ArrowRight } from "lucide-react";
import Link from "next/link";
import { api, ApiError, type InvoiceRow, type CustomerRow, type PaymentRow, type FollowUpRow, type DisputeRow, type ReminderSettings } from "@/lib/api-client";
import { downloadCsv } from "@/lib/csv";
import { useSession } from "@/components/dashboard/SessionContext";

function Toggle({ label, desc, defaultOn }: { label: string; desc: string; defaultOn?: boolean }) {
  const [on, setOn] = useState(!!defaultOn);
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-0">
      <div>
        <p className="text-sm font-medium text-ink">{label}</p>
        <p className="text-xs text-ink-soft">{desc}</p>
      </div>
      <button
        onClick={() => setOn((o) => !o)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-blue" : "bg-border"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : "translate-x-0.5"}`} />
      </button>
    </div>
  );
}

const CAN_MANAGE = ["OWNER", "ADMIN"];

export default function SettingsPage() {
  const session = useSession();
  const canManage = CAN_MANAGE.includes(session.role);
  const [orgName, setOrgName] = useState(session.organizationName);
  const [orgPhone, setOrgPhone] = useState("");
  const [savingOrg, setSavingOrg] = useState(false);
  const [orgSaved, setOrgSaved] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [integrations, setIntegrations] = useState<{
    email: boolean;
    whatsapp: boolean;
    fileStorage: boolean;
    analytics: boolean;
  } | null>(null);
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings | null>(null);

  useEffect(() => {
    api
      .get<typeof integrations>("/api/org/integrations")
      .then(setIntegrations)
      .catch(() => setIntegrations(null));
    api
      .get<ReminderSettings>("/api/org/reminder-settings")
      .then(setReminderSettings)
      .catch(() => setReminderSettings(null));
    api
      .get<{ name: string | null; phone: string | null }>("/api/org")
      .then((d) => setOrgPhone(d.phone ?? ""))
      .catch(() => {});
  }, []);

  async function saveOrgName(e: React.FormEvent) {
    e.preventDefault();
    setSavingOrg(true);
    setOrgSaved(false);
    try {
      await api.patch("/api/org", { name: orgName, phone: orgPhone });
      setOrgSaved(true);
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "Could not save.");
    } finally {
      setSavingOrg(false);
    }
  }

  async function exportAllData() {
    setExporting(true);
    try {
      const [invoices, customers, payments, followUps, disputes] = await Promise.all([
        api.get<InvoiceRow[]>("/api/invoices"),
        api.get<CustomerRow[]>("/api/customers"),
        api.get<PaymentRow[]>("/api/payments"),
        api.get<FollowUpRow[]>("/api/followups"),
        // Disputes management is a Growth-plan feature — a Free/Starter org
        // gets a 403 here, which must not sink the rest of this export.
        api.get<DisputeRow[]>("/api/disputes").catch(() => [] as DisputeRow[]),
      ]);
      downloadCsv("duespilot-export-invoices.csv", invoices as unknown as Record<string, string | number>[]);
      downloadCsv("duespilot-export-customers.csv", customers as unknown as Record<string, string | number>[]);
      downloadCsv("duespilot-export-payments.csv", payments as unknown as Record<string, string | number>[]);
      downloadCsv("duespilot-export-followups.csv", followUps as unknown as Record<string, string | number>[]);
      downloadCsv("duespilot-export-disputes.csv", disputes as unknown as Record<string, string | number>[]);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-light text-blue">
              <CreditCard className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold text-ink">Plan &amp; Billing</p>
              <p className="text-xs text-ink-soft">Your plan, usage limits, temporary access and billing history.</p>
            </div>
          </div>
          <Button href="/dashboard/billing" variant="outline" size="sm">
            Open <ArrowRight className="h-4 w-4" />
          </Button>
        </CardBody>
      </Card>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Organisation</h2></CardHeader>
        <CardBody>
          <form onSubmit={saveOrgName} className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-ink">Business name</span>
              <input
                value={orgName}
                onChange={(e) => { setOrgName(e.target.value); setOrgSaved(false); }}
                disabled={!canManage}
                className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm disabled:bg-bg disabled:text-ink-soft"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-ink">Phone number</span>
              <input
                value={orgPhone}
                onChange={(e) => { setOrgPhone(e.target.value); setOrgSaved(false); }}
                disabled={!canManage}
                placeholder="e.g. +91 98765 43210"
                className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm disabled:bg-bg disabled:text-ink-soft"
              />
              <span className="mt-1 block text-xs text-ink-soft">Shown to the DuesPilot team only.</span>
            </label>
            {canManage && (
              <div className="sm:col-span-2">
                <Button type="submit" size="sm" disabled={savingOrg}>
                  {savingOrg ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
                </Button>
                {orgSaved && <span className="ml-3 text-xs text-success">Saved.</span>}
              </div>
            )}
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <h2 className="font-semibold text-ink">API &amp; Webhooks</h2>
          <Link href="/dashboard/settings/developers" className="text-xs font-medium text-blue hover:underline">
            Manage keys &amp; endpoints &rarr;
          </Link>
        </CardHeader>
        <CardBody>
          <p className="text-sm text-ink-soft">
            Connect DuesPilot to anything that speaks HTTP — your own software, middleware that reads Tally, or
            a no-code tool like Zapier, Make or n8n. Read and write your data with an API key, and get a signed
            call to your own URL the moment something changes here.
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <h2 className="font-semibold text-ink">Tally / Busy Export</h2>
          <Link href="/dashboard/settings/erp-export" className="text-xs font-medium text-blue hover:underline">
            Open &rarr;
          </Link>
        </CardHeader>
        <CardBody>
          <p className="text-sm text-ink-soft">
            Download your customers, invoices and payments as a Tally-compatible XML file or a Busy-compatible
            Excel file, ready to import straight into your own accounting software. Growth plan and above.
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <h2 className="font-semibold text-ink">Custom Fields</h2>
          <Link href="/dashboard/settings/custom-fields" className="text-xs font-medium text-blue hover:underline">
            Manage fields &rarr;
          </Link>
        </CardHeader>
        <CardBody>
          <p className="text-sm text-ink-soft">
            Track your own fields on customers and invoices — a sales route, a dealer category, a PO number.
            They appear on the forms, in filters and saved views, and as mappable columns when you import a
            spreadsheet. Growth plan and above.
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <h2 className="font-semibold text-ink">Reminder Preferences</h2>
          <Link href="/dashboard/reminders" className="text-xs font-medium text-blue hover:underline">
            Manage schedule &amp; activity &rarr;
          </Link>
        </CardHeader>
        <CardBody>
          <div className="mb-3 flex items-center justify-between gap-4 border-b border-border py-3">
            <div>
              <p className="text-sm font-medium text-ink">Email reminders</p>
              <p className="text-xs text-ink-soft">
                {reminderSettings
                  ? `Real, DB-backed: a daily job emails customers ${reminderSettings.reminderUpcomingDays} day(s) before due, and at ${reminderSettings.reminderOverdueDays.split(",").length} overdue milestone(s).`
                  : "Loading current schedule…"}
              </p>
            </div>
            <Badge tone={reminderSettings?.remindersEmailEnabled ? "success" : "neutral"}>
              {reminderSettings ? (reminderSettings.remindersEmailEnabled ? "Enabled" : "Disabled") : "—"}
            </Badge>
          </div>
          <div className="mb-3 flex items-center justify-between gap-4 border-b border-border py-3">
            <div>
              <p className="text-sm font-medium text-ink">Owner digests</p>
              <p className="text-xs text-ink-soft">
                {reminderSettings
                  ? `Daily digest ${reminderSettings.digestDailyEnabled ? "on" : "off"} · Weekly digest ${reminderSettings.digestWeeklyEnabled ? "on" : "off"} — emailed to owners and admins. Switch them on under Reminders.`
                  : "Loading…"}
              </p>
            </div>
            <Badge tone={reminderSettings?.digestDailyEnabled || reminderSettings?.digestWeeklyEnabled ? "success" : "neutral"}>
              {reminderSettings ? (reminderSettings.digestDailyEnabled || reminderSettings.digestWeeklyEnabled ? "Enabled" : "Off") : "—"}
            </Badge>
          </div>
          <div className="mb-3 flex items-center justify-between gap-4 border-b border-border py-3">
            <div>
              <p className="text-sm font-medium text-ink">Promise-to-pay alerts</p>
              <p className="text-xs text-ink-soft">
                When a promised payment date passes with the invoice still open, the assigned user and all
                owners/admins get a notification — once per broken promise. Always on.
              </p>
            </div>
            <Badge tone="success">Enabled</Badge>
          </div>
          <p className="mb-2 text-xs text-warning">
            The toggle below reflects intent only — this channel isn&rsquo;t wired up yet.
          </p>
          <Toggle label="WhatsApp reminders" desc="Requires the official WhatsApp Business Platform integration to be configured." />
        </CardBody>
      </Card>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Integrations</h2></CardHeader>
        <CardBody className="space-y-3">
          {[
            {
              key: "email" as const,
              name: "Email provider (Resend)",
              env: "RESEND_API_KEY",
              note: "Sends new-signup alerts to the owner, and powers automated invoice reminders. Until a custom sending domain is verified in Resend, reminders to customers will log as “Failed” — see Reminders for details.",
            },
            {
              key: "whatsapp" as const,
              name: "WhatsApp Business Platform",
              env: "WHATSAPP_BUSINESS_TOKEN, WHATSAPP_PHONE_ID",
              note: null,
            },
            {
              key: "fileStorage" as const,
              name: "File storage (invoice & dispute attachments)",
              env: "BLOB_READ_WRITE_TOKEN (Vercel Blob)",
              note: null,
            },
            {
              key: "analytics" as const,
              name: "Google Analytics 4 / GTM",
              env: "NEXT_PUBLIC_GA_MEASUREMENT_ID",
              note: null,
            },
          ].map((i) => {
            const connected = integrations?.[i.key] ?? false;
            return (
              <div key={i.key} className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-0">
                <div>
                  <span className="text-sm text-ink">{i.name}</span>
                  <p className="text-xs text-ink-soft">{connected ? (i.note ?? "Connected.") : `Needs: ${i.env}`}</p>
                </div>
                <Badge tone={connected ? "success" : "neutral"}>{connected ? "Connected" : "Not connected"}</Badge>
              </div>
            );
          })}
        </CardBody>
      </Card>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Data &amp; Privacy</h2></CardHeader>
        <CardBody className="space-y-3 text-sm text-ink-soft">
          <p>Your organisation&rsquo;s data is isolated from every other organisation on DuesPilot (every query is scoped by organisation id).</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={exportAllData} disabled={exporting}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Export all data (CSV)"}
            </Button>
            <Button variant="outline" size="sm" disabled title="Not yet implemented — see known limitations">
              Request account deletion
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
