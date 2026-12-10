"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import type { PlanKey } from "@/lib/plans";

const PLAN_OPTIONS: PlanKey[] = ["FREE", "STARTER", "GROWTH", "CUSTOM"];

const PLAN_BADGE: Record<PlanKey, string> = {
  FREE: "bg-bg text-ink-soft",
  STARTER: "bg-blue/10 text-blue",
  GROWTH: "bg-teal/10 text-teal",
  CUSTOM: "bg-navy/10 text-navy",
};

export function OrgPlanEditor({
  organizationId,
  initialPlan,
  initialCustomerLimit,
  initialInvoiceLimit,
  initialAiAllowance,
}: {
  organizationId: string;
  initialPlan: PlanKey;
  initialCustomerLimit: number | null;
  initialInvoiceLimit: number | null;
  initialAiAllowance: number | null;
}) {
  const [plan, setPlan] = useState<PlanKey>(initialPlan);
  const [editing, setEditing] = useState(false);
  const [custCap, setCustCap] = useState(initialCustomerLimit ?? 250);
  const [invCap, setInvCap] = useState(initialInvoiceLimit ?? 250);
  const [aiCap, setAiCap] = useState(initialAiAllowance ?? 1000);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(nextPlan: PlanKey) {
    setSaving(true);
    setError(null);
    try {
      await api.patch("/api/platform/organizations/subscription", {
        organizationId,
        planKey: nextPlan,
        customCustomerLimit: nextPlan === "CUSTOM" ? custCap : undefined,
        customInvoiceLimit: nextPlan === "CUSTOM" ? invCap : undefined,
        customAiMonthlyAllowance: nextPlan === "CUSTOM" ? aiCap : undefined,
      });
      setPlan(nextPlan);
      setEditing(nextPlan === "CUSTOM"); // keep the custom-limit fields open to confirm
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update plan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <select
        value={plan}
        disabled={saving}
        onChange={(e) => {
          const next = e.target.value as PlanKey;
          if (next === "CUSTOM") {
            setPlan(next);
            setEditing(true); // wait for limits before saving
          } else {
            void save(next);
          }
        }}
        className={`rounded-full border-0 px-2 py-1 text-xs font-semibold outline-none ${PLAN_BADGE[plan]}`}
      >
        {PLAN_OPTIONS.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>

      {plan === "CUSTOM" && editing && (
        <div className="flex flex-col items-end gap-1 rounded-lg border border-border bg-white p-2 text-xs shadow-sm">
          <label className="flex items-center gap-1.5">
            Customers
            <input
              type="number"
              min={1}
              value={custCap}
              onChange={(e) => setCustCap(Number(e.target.value))}
              className="w-20 rounded border border-border px-1.5 py-0.5"
            />
          </label>
          <label className="flex items-center gap-1.5">
            Invoices
            <input
              type="number"
              min={1}
              value={invCap}
              onChange={(e) => setInvCap(Number(e.target.value))}
              className="w-20 rounded border border-border px-1.5 py-0.5"
            />
          </label>
          <label className="flex items-center gap-1.5">
            AI/month
            <input
              type="number"
              min={0}
              value={aiCap}
              onChange={(e) => setAiCap(Number(e.target.value))}
              className="w-20 rounded border border-border px-1.5 py-0.5"
            />
          </label>
          <button
            type="button"
            disabled={saving}
            onClick={() => void save("CUSTOM")}
            className="mt-0.5 rounded-md bg-navy px-2 py-1 font-semibold text-white"
          >
            {saving ? "Saving…" : "Save limits"}
          </button>
        </div>
      )}
      {error && <span className="text-[10px] text-error">{error}</span>}
    </div>
  );
}
