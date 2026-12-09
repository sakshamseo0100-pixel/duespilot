"use client";

import { useState } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { formatDate } from "@/lib/utils";
import { customers, invoices, type Dispute } from "@/lib/mock-data";
import { useDashboardData } from "@/components/dashboard/DashboardDataContext";

const STATUS_OPTIONS: Dispute["status"][] = ["Open", "Under Review", "Awaiting Customer", "Resolved", "Rejected"];
const toneFor: Record<Dispute["status"], "error" | "warning" | "blue" | "success" | "neutral"> = {
  Open: "error",
  "Under Review": "warning",
  "Awaiting Customer": "blue",
  Resolved: "success",
  Rejected: "neutral",
};

export default function DisputesPage() {
  const { disputes, updateDisputeStatus } = useDashboardData();
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  return (
    <div className="space-y-4">
      {disputes.map((d) => {
        const customer = customers.find((c) => c.id === d.customerId);
        const invoice = invoices.find((i) => i.id === d.invoiceId);
        return (
          <Card key={d.id}>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-ink">
                  {d.id} &middot; {invoice?.invoiceNumber} &middot; {customer?.company}
                </h3>
                <p className="text-xs text-ink-soft">
                  Raised {formatDate(d.raisedDate)} &middot; Assigned to {d.assignedTo}
                </p>
              </div>
              <Badge tone={toneFor[d.status]}>{d.status}</Badge>
            </CardHeader>
            <CardBody className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Badge tone="neutral">{d.category}</Badge>
                {d.nextActionDate && <Badge tone="warning">Next action {formatDate(d.nextActionDate)}</Badge>}
              </div>
              <p className="text-sm text-ink-soft">{d.description}</p>
              {d.resolutionNotes && (
                <p className="rounded-lg bg-bg px-3.5 py-2.5 text-xs text-ink-soft">
                  <strong className="text-ink">Resolution notes:</strong> {d.resolutionNotes}
                </p>
              )}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <select
                  value={d.status}
                  onChange={(e) => updateDisputeStatus(d.id, e.target.value as Dispute["status"], notesDraft[d.id])}
                  className="rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="Add resolution note..."
                  value={notesDraft[d.id] ?? ""}
                  onChange={(e) => setNotesDraft((n) => ({ ...n, [d.id]: e.target.value }))}
                  className="flex-1 rounded-lg border border-border px-3.5 py-2 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                />
              </div>
            </CardBody>
          </Card>
        );
      })}
      {disputes.length === 0 && (
        <Card className="p-8 text-center text-sm text-ink-soft">No disputes logged in this demo data set.</Card>
      )}
    </div>
  );
}
