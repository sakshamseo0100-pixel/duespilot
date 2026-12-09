"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { formatDate } from "@/lib/utils";
import { customers, invoices, type FollowUp } from "@/lib/mock-data";
import { useDashboardData } from "@/components/dashboard/DashboardDataContext";

const PRIORITIES = ["All", "High", "Medium", "Low"] as const;
const STATUS_OPTIONS: FollowUp["status"][] = ["Scheduled", "Sent", "Responded", "No Response", "Promise to Pay"];

export default function FollowUpsPage() {
  const { followUps, updateFollowUpStatus } = useDashboardData();
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>("All");

  const rows = useMemo(() => {
    let list = followUps.map((f) => ({
      ...f,
      customer: customers.find((c) => c.id === f.customerId)!,
      invoice: invoices.find((i) => i.id === f.invoiceId),
    }));
    if (priority !== "All") list = list.filter((f) => f.priority === priority);
    const order = { High: 0, Medium: 1, Low: 2 };
    return list.sort((a, b) => order[a.priority] - order[b.priority]);
  }, [followUps, priority]);

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-2 p-4">
        <span className="text-sm font-medium text-ink-soft">Priority:</span>
        {PRIORITIES.map((p) => (
          <button
            key={p}
            onClick={() => setPriority(p)}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              priority === p ? "bg-navy text-white" : "bg-bg text-ink-soft hover:bg-border/50"
            }`}
          >
            {p}
          </button>
        ))}
      </Card>

      <div className="grid gap-4">
        {rows.map((f) => (
          <Card key={f.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/dashboard/customers/${f.customer.id}`} className="font-medium text-blue hover:underline">
                  {f.customer.company}
                </Link>
                <Badge tone={f.priority === "High" ? "error" : f.priority === "Medium" ? "warning" : "neutral"}>
                  {f.priority} priority
                </Badge>
                <Badge tone="blue">{f.channel}</Badge>
              </div>
              <p className="mt-1 text-sm text-ink-soft">
                {f.invoice?.invoiceNumber} &middot; Next action: {f.nextAction}
              </p>
              <p className="mt-0.5 text-xs text-ink-soft">
                Last contact {formatDate(f.lastContact)}
                {f.promiseToPayDate && <> &middot; Promise to pay {formatDate(f.promiseToPayDate)}</>}
              </p>
            </div>
            <select
              value={f.status}
              onChange={(e) => updateFollowUpStatus(f.id, e.target.value as FollowUp["status"])}
              className="rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Card>
        ))}
        {rows.length === 0 && (
          <Card className="p-8 text-center text-sm text-ink-soft">No follow-ups match this priority.</Card>
        )}
      </div>

      <Card className="flex items-center justify-between p-4 text-xs text-ink-soft">
        <span>Reminders shown here reflect scheduling and status only — no messages are actually sent in this demo.</span>
        <Button variant="outline" size="sm" disabled>
          Send scheduled reminders
        </Button>
      </Card>
    </div>
  );
}
