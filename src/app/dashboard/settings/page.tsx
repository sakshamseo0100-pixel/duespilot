"use client";

import { useState } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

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
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            on ? "translate-x-5" : "translate-x-0.5"
          }`}
        />
      </button>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <h2 className="font-semibold text-ink">Organisation</h2>
        </CardHeader>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="font-medium text-ink">Business name</span>
            <input defaultValue="Shree Industries Pvt. Ltd." className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm" />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">GSTIN</span>
            <input defaultValue="09AAAAA0000A1Z5" className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm" />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">City</span>
            <input defaultValue="Ghaziabad" className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm" />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Default payment terms</span>
            <select defaultValue="30" className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm">
              {[15, 30, 45, 60].map((d) => (
                <option key={d} value={d}>
                  Net {d} days
                </option>
              ))}
            </select>
          </label>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="font-semibold text-ink">Reminder Preferences</h2>
        </CardHeader>
        <CardBody>
          <Toggle label="Email reminders" desc="Send automated email reminders for upcoming and overdue invoices." defaultOn />
          <Toggle label="WhatsApp reminders" desc="Requires official WhatsApp Business Platform integration to be configured." />
          <Toggle label="Weekly summary email" desc="A weekly outstanding and overdue summary to the finance manager." defaultOn />
          <Toggle label="Promise-to-pay alerts" desc="Notify the assigned user when a promised payment date passes." defaultOn />
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <h2 className="font-semibold text-ink">Integrations</h2>
        </CardHeader>
        <CardBody className="space-y-3">
          {[
            { name: "Email provider (SMTP / transactional)", status: "Not connected" },
            { name: "WhatsApp Business Platform", status: "Not connected" },
            { name: "TallyPrime", status: "Coming soon" },
            { name: "Zoho Books", status: "Coming soon" },
            { name: "Google Analytics 4 / GTM", status: "Not connected" },
          ].map((i) => (
            <div key={i.name} className="flex items-center justify-between border-b border-border py-2.5 last:border-0">
              <span className="text-sm text-ink">{i.name}</span>
              <div className="flex items-center gap-2">
                <Badge tone="neutral">{i.status}</Badge>
                <Button variant="outline" size="sm" disabled>
                  Connect
                </Button>
              </div>
            </div>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="font-semibold text-ink">Data &amp; Privacy</h2>
        </CardHeader>
        <CardBody className="space-y-3 text-sm text-ink-soft">
          <p>Your organisation&rsquo;s data is isolated from other organisations on DuesPilot.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled>
              Export all data
            </Button>
            <Button variant="outline" size="sm" disabled>
              Request account deletion
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
