"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import { api } from "@/lib/api-client";

type Status = "IMPLEMENTED" | "NEEDS_IMPROVEMENT" | "PLANNED" | "IN_DEVELOPMENT" | "BLOCKED";
type Priority = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

type Feature = {
  id: string;
  featureName: string;
  category: string;
  description: string | null;
  status: Status;
  priority: Priority;
  businessImpact: string | null;
  implementationNotes: string | null;
  createdAt: string;
  updatedAt: string;
};

const STATUSES: Status[] = ["IMPLEMENTED", "NEEDS_IMPROVEMENT", "PLANNED", "IN_DEVELOPMENT", "BLOCKED"];
const PRIORITIES: Priority[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

const STATUS_LABEL: Record<Status, string> = {
  IMPLEMENTED: "Implemented",
  NEEDS_IMPROVEMENT: "Needs Improvement",
  PLANNED: "Planned",
  IN_DEVELOPMENT: "In Development",
  BLOCKED: "Blocked",
};

const STATUS_STYLE: Record<Status, string> = {
  IMPLEMENTED: "bg-teal/10 text-teal",
  NEEDS_IMPROVEMENT: "bg-amber-100 text-amber-700",
  PLANNED: "bg-bg text-ink-soft",
  IN_DEVELOPMENT: "bg-blue/10 text-blue",
  BLOCKED: "bg-red-100 text-red-700",
};

const PRIORITY_STYLE: Record<Priority, string> = {
  CRITICAL: "bg-red-100 text-red-700",
  HIGH: "bg-amber-100 text-amber-700",
  MEDIUM: "bg-blue/10 text-blue",
  LOW: "bg-bg text-ink-soft",
};

function KpiCard({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">{label}</p>
      <p className={`mt-1.5 text-2xl font-bold ${tone ?? "text-navy"}`}>{value}</p>
    </Card>
  );
}

export function FeatureTracker() {
  const [features, setFeatures] = useState<Feature[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<Status | "ALL">("ALL");
  const [priorityFilter, setPriorityFilter] = useState<Priority | "ALL">("ALL");
  const [expanded, setExpanded] = useState<string | null>(null);

  function load() {
    api
      .get<{ features: Feature[] }>("/api/platform/features")
      .then((d) => setFeatures(d.features))
      .catch(() => setFeatures([]))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  const categories = useMemo(
    () => Array.from(new Set(features.map((f) => f.category))).sort(),
    [features]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return features.filter((f) => {
      if (categoryFilter !== "ALL" && f.category !== categoryFilter) return false;
      if (statusFilter !== "ALL" && f.status !== statusFilter) return false;
      if (priorityFilter !== "ALL" && f.priority !== priorityFilter) return false;
      if (q && !f.featureName.toLowerCase().includes(q) && !f.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [features, search, categoryFilter, statusFilter, priorityFilter]);

  const total = features.length;
  const counts = useMemo(() => {
    const c: Record<Status, number> = { IMPLEMENTED: 0, NEEDS_IMPROVEMENT: 0, PLANNED: 0, IN_DEVELOPMENT: 0, BLOCKED: 0 };
    features.forEach((f) => c[f.status]++);
    return c;
  }, [features]);

  const overallPct = total > 0 ? Math.round((counts.IMPLEMENTED / total) * 100) : 0;

  const categoryCompletion = useMemo(() => {
    const byCategory = new Map<string, { total: number; done: number }>();
    features.forEach((f) => {
      const entry = byCategory.get(f.category) ?? { total: 0, done: 0 };
      entry.total++;
      if (f.status === "IMPLEMENTED") entry.done++;
      byCategory.set(f.category, entry);
    });
    return Array.from(byCategory.entries())
      .map(([category, v]) => ({ category, pct: Math.round((v.done / v.total) * 100), ...v }))
      .sort((a, b) => a.category.localeCompare(b.category));
  }, [features]);

  const topCriticalMissing = useMemo(
    () =>
      features
        .filter((f) => f.priority === "CRITICAL" && f.status !== "IMPLEMENTED")
        .slice(0, 5),
    [features]
  );

  const topToImprove = useMemo(
    () =>
      features
        .filter((f) => f.status === "NEEDS_IMPROVEMENT")
        .sort((a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority))
        .slice(0, 5),
    [features]
  );

  const recommendedNext = useMemo(
    () =>
      features
        .filter((f) => f.status === "PLANNED" && (f.priority === "CRITICAL" || f.priority === "HIGH"))
        .sort((a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority))
        .slice(0, 5),
    [features]
  );

  async function updateField(id: string, field: "status" | "priority", value: string) {
    setFeatures((prev) => prev.map((f) => (f.id === id ? { ...f, [field]: value } : f)));
    try {
      await api.patch(`/api/platform/features/${id}`, { [field]: value });
    } catch {
      load();
    }
  }

  if (loading) {
    return <Card className="p-6 text-sm text-ink-soft">Loading feature tracker…</Card>;
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard label="Total Features" value={total} />
        <KpiCard label="Implemented" value={counts.IMPLEMENTED} tone="text-teal" />
        <KpiCard label="Needs Improvement" value={counts.NEEDS_IMPROVEMENT} tone="text-amber-600" />
        <KpiCard label="Planned" value={counts.PLANNED} />
        <KpiCard label="In Development" value={counts.IN_DEVELOPMENT} tone="text-blue" />
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-ink">Overall completion</h2>
          <span className="text-sm font-semibold text-navy">{overallPct}%</span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-bg">
          <div className="h-full rounded-full bg-teal" style={{ width: `${overallPct}%` }} />
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categoryCompletion.map((c) => (
            <div key={c.category}>
              <div className="flex items-center justify-between text-xs">
                <span className="truncate text-ink-soft" title={c.category}>{c.category}</span>
                <span className="shrink-0 font-medium text-ink">{c.pct}%</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-bg">
                <div className="h-full rounded-full bg-blue" style={{ width: `${c.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-ink">Top 5 critical missing</h3>
          <ul className="mt-3 space-y-2">
            {topCriticalMissing.length === 0 && <li className="text-xs text-ink-soft">None — nice.</li>}
            {topCriticalMissing.map((f) => (
              <li key={f.id} className="text-xs">
                <span className="font-medium text-ink">{f.featureName}</span>
                <span className="text-ink-soft"> — {STATUS_LABEL[f.status]}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-ink">Top 5 to improve</h3>
          <ul className="mt-3 space-y-2">
            {topToImprove.length === 0 && <li className="text-xs text-ink-soft">None flagged.</li>}
            {topToImprove.map((f) => (
              <li key={f.id} className="text-xs">
                <span className="font-medium text-ink">{f.featureName}</span>
                <span className="text-ink-soft"> — {f.priority}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-ink">Recommended next tasks</h3>
          <ul className="mt-3 space-y-2">
            {recommendedNext.length === 0 && <li className="text-xs text-ink-soft">None flagged.</li>}
            {recommendedNext.map((f) => (
              <li key={f.id} className="text-xs">
                <span className="font-medium text-ink">{f.featureName}</span>
                <span className="text-ink-soft"> — {f.priority}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search features…"
              className="w-48 rounded-lg border border-border px-3 py-1.5 text-sm"
            />
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="rounded-lg border border-border px-2 py-1.5 text-sm">
              <option value="ALL">All categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as Status | "ALL")} className="rounded-lg border border-border px-2 py-1.5 text-sm">
              <option value="ALL">All statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
            <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as Priority | "ALL")} className="rounded-lg border border-border px-2 py-1.5 text-sm">
              <option value="ALL">All priorities</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <span className="ml-auto text-xs text-ink-soft">{filtered.length} of {total}</span>
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <th className="px-4 py-3">Feature</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Business impact</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((f) => (
                <Fragment key={f.id}>
                  <tr
                    className="cursor-pointer border-b border-border last:border-0 hover:bg-bg"
                    onClick={() => setExpanded(expanded === f.id ? null : f.id)}
                  >
                    <td className="px-4 py-3 font-medium text-ink">{f.featureName}</td>
                    <td className="px-4 py-3 text-xs text-ink-soft">{f.category.replace(/^[A-Z]\.\s*/, "")}</td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={f.status}
                        onChange={(e) => updateField(f.id, "status", e.target.value)}
                        className={`rounded-full border-0 px-2 py-1 text-xs font-semibold outline-none ${STATUS_STYLE[f.status]}`}
                      >
                        {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={f.priority}
                        onChange={(e) => updateField(f.id, "priority", e.target.value)}
                        className={`rounded-full border-0 px-2 py-1 text-xs font-semibold outline-none ${PRIORITY_STYLE[f.priority]}`}
                      >
                        {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-soft">{f.businessImpact ?? "—"}</td>
                  </tr>
                  {expanded === f.id && (f.description || f.implementationNotes) && (
                    <tr className="border-b border-border bg-bg last:border-0">
                      <td colSpan={5} className="px-4 py-3 text-xs text-ink-soft">
                        {f.description && <p><span className="font-semibold text-ink">Description:</span> {f.description}</p>}
                        {f.implementationNotes && <p className="mt-1"><span className="font-semibold text-ink">Notes:</span> {f.implementationNotes}</p>}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-sm text-ink-soft">No features match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
