"use client";

import { Users, FileText, Wallet, ShieldAlert, CheckCheck } from "lucide-react";
import type { ComponentType } from "react";

export type MetricKey =
  | "newCustomers"
  | "invoicesCreated"
  | "paymentsReceived"
  | "disputesRaised"
  | "reconciliations";

export const ALL_METRICS: MetricKey[] = [
  "newCustomers",
  "invoicesCreated",
  "paymentsReceived",
  "disputesRaised",
  "reconciliations",
];

const METRICS: { key: MetricKey; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { key: "newCustomers", label: "New Customers", icon: Users },
  { key: "invoicesCreated", label: "Invoices Created", icon: FileText },
  { key: "paymentsReceived", label: "Payments Received", icon: Wallet },
  { key: "disputesRaised", label: "Disputes Raised", icon: ShieldAlert },
  { key: "reconciliations", label: "Reconciliations", icon: CheckCheck },
];

// Lets a person show only the metrics they actually care about in the
// Business Activity card — e.g. just "Payments Received" if dues aren't
// their focus right now. Used on both the Overview dashboard and Reports.
export function MetricFilter({
  selected,
  onChange,
}: {
  selected: Set<MetricKey>;
  onChange: (next: Set<MetricKey>) => void;
}) {
  function toggle(key: MetricKey) {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(next);
  }

  return (
    <div className="flex flex-wrap gap-2">
      {METRICS.map((m) => {
        const active = selected.has(m.key);
        const Icon = m.icon;
        return (
          <button
            key={m.key}
            type="button"
            onClick={() => toggle(m.key)}
            className={
              active
                ? "flex items-center gap-1.5 rounded-full border border-blue bg-blue/10 px-3 py-1.5 text-xs font-medium text-blue dark:border-blue-400 dark:bg-blue-400/15 dark:text-blue-300"
                : "flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-soft hover:border-blue/30 hover:text-ink"
            }
          >
            <Icon className="h-3.5 w-3.5" />
            {m.label}
          </button>
        );
      })}
    </div>
  );
}
