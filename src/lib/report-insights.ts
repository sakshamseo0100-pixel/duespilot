// Turns the already-fetched Invoices / Customers / FollowUps / Disputes
// arrays (same data the Reports page's CSV exports use) into the
// higher-level story a finance owner actually wants: headline KPIs, an
// ageing breakdown, risk/concentration insight, a short list of alerts,
// and a handful of concrete next actions. Everything here is a pure,
// deterministic computation over real records already in the browser —
// no network calls, no invented numbers, no "AI" framing.

import type { CustomerRow, DisputeRow, FollowUpRow, InvoiceRow } from "@/lib/api-client";
import { formatINR, daysBetween } from "@/lib/utils";

// --- KPIs ---------------------------------------------------------------

export type Kpis = {
  totalOutstanding: number;
  totalOverdue: number;
  collectionRate: number; // 0-100, % of invoiced amount already collected
  avgDaysOverdue: number;
  highRiskCount: number;
  openDisputes: number;
};

export function computeKpis(
  invoices: InvoiceRow[],
  customers: CustomerRow[],
  disputes: DisputeRow[],
  nowMs: number
): Kpis {
  const active = invoices.filter((i) => i.status !== "CANCELLED");
  const totalInvoiced = active.reduce((s, i) => s + i.amount, 0);
  const totalOutstanding = active.reduce((s, i) => s + i.outstanding, 0);
  const totalOverdue = active.filter((i) => i.status === "OVERDUE").reduce((s, i) => s + i.outstanding, 0);
  const collected = totalInvoiced - totalOutstanding;
  const collectionRate = totalInvoiced > 0 ? (collected / totalInvoiced) * 100 : 0;

  const overdueInvoices = active.filter((i) => i.status === "OVERDUE" && i.outstanding > 0);
  const avgDaysOverdue =
    overdueInvoices.length > 0
      ? overdueInvoices.reduce((s, i) => s + Math.max(0, daysBetween(i.dueDate, new Date(nowMs))), 0) /
        overdueInvoices.length
      : 0;

  const highRiskCount = customers.filter((c) => c.riskTier === "HIGH").length;
  const openDisputes = disputes.filter((d) => d.status !== "RESOLVED" && d.status !== "REJECTED").length;

  return { totalOutstanding, totalOverdue, collectionRate, avgDaysOverdue, highRiskCount, openDisputes };
}

// --- Ageing ---------------------------------------------------------------

export type AgeingBucket = { label: string; amount: number };

export function computeAgeing(invoices: InvoiceRow[], nowMs: number): AgeingBucket[] {
  const buckets: Record<string, number> = {
    "Not Due": 0,
    "0-15 days": 0,
    "16-30 days": 0,
    "31-60 days": 0,
    "60+ days": 0,
  };
  for (const inv of invoices) {
    if (inv.outstanding <= 0 || inv.status === "CANCELLED") continue;
    const dueTime = new Date(inv.dueDate).getTime();
    if (dueTime >= nowMs) {
      buckets["Not Due"] += inv.outstanding;
      continue;
    }
    const overdueDays = Math.round((nowMs - dueTime) / 86400000);
    if (overdueDays <= 15) buckets["0-15 days"] += inv.outstanding;
    else if (overdueDays <= 30) buckets["16-30 days"] += inv.outstanding;
    else if (overdueDays <= 60) buckets["31-60 days"] += inv.outstanding;
    else buckets["60+ days"] += inv.outstanding;
  }
  return Object.entries(buckets).map(([label, amount]) => ({ label, amount }));
}

// --- Customer insights ------------------------------------------------

export type RiskDistributionEntry = { tier: "LOW" | "MEDIUM" | "HIGH"; count: number; amount: number };

export function computeRiskDistribution(customers: CustomerRow[]): RiskDistributionEntry[] {
  const order: Array<"LOW" | "MEDIUM" | "HIGH"> = ["LOW", "MEDIUM", "HIGH"];
  return order.map((tier) => {
    const matches = customers.filter((c) => c.riskTier === tier);
    return { tier, count: matches.length, amount: matches.reduce((s, c) => s + c.totalOutstanding, 0) };
  });
}

export type ConcentrationEntry = { customerId: string; name: string; amount: number; pct: number };

export function computeConcentration(customers: CustomerRow[]): {
  top: ConcentrationEntry[];
  top5Pct: number;
  totalOutstanding: number;
} {
  const totalOutstanding = customers.reduce((s, c) => s + c.totalOutstanding, 0);
  const sorted = [...customers].filter((c) => c.totalOutstanding > 0).sort((a, b) => b.totalOutstanding - a.totalOutstanding);
  const top = sorted.slice(0, 5).map((c) => ({
    customerId: c.id,
    name: c.businessName,
    amount: c.totalOutstanding,
    pct: totalOutstanding > 0 ? (c.totalOutstanding / totalOutstanding) * 100 : 0,
  }));
  const top5Pct = top.reduce((s, c) => s + c.pct, 0);
  return { top, top5Pct, totalOutstanding };
}

// --- Alerts & recommendations -------------------------------------------

export type Alert = { id: string; severity: "error" | "warning" | "info"; text: string };
export type Recommendation = { id: string; text: string };

export function generateAlerts(args: {
  ageing: AgeingBucket[];
  kpis: Kpis;
  concentration: { top: ConcentrationEntry[]; top5Pct: number };
  followUps: FollowUpRow[];
  disputes: DisputeRow[];
  nowMs: number;
}): Alert[] {
  const { ageing, kpis, concentration, followUps, disputes, nowMs } = args;
  const alerts: Alert[] = [];

  const over60 = ageing.find((b) => b.label === "60+ days")?.amount ?? 0;
  const totalAcrossBuckets = ageing.reduce((s, b) => s + b.amount, 0);
  if (over60 > 0 && totalAcrossBuckets > 0) {
    const pct = (over60 / totalAcrossBuckets) * 100;
    if (pct >= 8) {
      alerts.push({
        id: "ageing-60",
        severity: pct >= 25 ? "error" : "warning",
        text: `${formatINR(over60, { compact: true })} (${pct.toFixed(0)}% of receivables) is more than 60 days overdue — your highest collection risk.`,
      });
    }
  }

  const brokenPromises = followUps.filter(
    (f) => f.promiseToPayDate && new Date(f.promiseToPayDate).getTime() < nowMs && f.status !== "RESOLVED"
  );
  if (brokenPromises.length > 0) {
    alerts.push({
      id: "broken-promises",
      severity: "error",
      text: `${brokenPromises.length} customer${brokenPromises.length > 1 ? "s" : ""} missed their promised payment date and ${brokenPromises.length > 1 ? "haven't" : "hasn't"} been marked resolved.`,
    });
  }

  const escalated = followUps.filter((f) => f.status === "ESCALATED");
  if (escalated.length > 0) {
    alerts.push({
      id: "escalated",
      severity: "error",
      text: `${escalated.length} follow-up${escalated.length > 1 ? "s are" : " is"} marked Escalated and need${escalated.length > 1 ? "" : "s"} attention.`,
    });
  }

  if (kpis.highRiskCount > 0) {
    alerts.push({
      id: "high-risk",
      severity: "warning",
      text: `${kpis.highRiskCount} customer${kpis.highRiskCount > 1 ? "s are" : " is"} flagged High risk based on payment history.`,
    });
  }

  if (concentration.top.length > 0 && concentration.top[0].pct >= 25) {
    alerts.push({
      id: "concentration",
      severity: "warning",
      text: `${concentration.top[0].name} alone accounts for ${concentration.top[0].pct.toFixed(0)}% of your total outstanding — a concentration risk.`,
    });
  }

  const staleFollowUps = followUps.filter(
    (f) =>
      ["PENDING", "SCHEDULED"].includes(f.status) &&
      daysBetween(f.lastContactAt ?? f.createdAt, new Date(nowMs)) >= 14
  );
  if (staleFollowUps.length > 0) {
    alerts.push({
      id: "stale-followups",
      severity: "warning",
      text: `${staleFollowUps.length} pending follow-up${staleFollowUps.length > 1 ? "s haven't" : " hasn't"} been touched in 14+ days.`,
    });
  }

  const idleDisputes = disputes.filter(
    (d) => ["OPEN", "UNDER_REVIEW", "AWAITING_CUSTOMER"].includes(d.status) && daysBetween(d.createdAt, new Date(nowMs)) >= 7
  );
  if (idleDisputes.length > 0) {
    alerts.push({
      id: "idle-disputes",
      severity: "warning",
      text: `${idleDisputes.length} dispute${idleDisputes.length > 1 ? "s have" : " has"} been open 7+ days without resolution.`,
    });
  }

  if (alerts.length === 0) {
    alerts.push({ id: "healthy", severity: "info", text: "No urgent issues detected — receivables look healthy right now." });
  }

  return alerts;
}

export function generateRecommendations(args: {
  ageing: AgeingBucket[];
  customers: CustomerRow[];
  followUps: FollowUpRow[];
  disputes: DisputeRow[];
  concentration: { top: ConcentrationEntry[] };
  nowMs: number;
}): Recommendation[] {
  const { ageing, customers, followUps, disputes, concentration, nowMs } = args;
  const recs: Recommendation[] = [];

  const over60 = ageing.find((b) => b.label === "60+ days")?.amount ?? 0;
  if (over60 > 0) {
    recs.push({
      id: "collect-60",
      text: `Prioritize collections on the ${formatINR(over60, { compact: true })} sitting in 60+ day overdue invoices before it ages further.`,
    });
  }

  const brokenPromises = followUps.filter(
    (f) => f.promiseToPayDate && new Date(f.promiseToPayDate).getTime() < nowMs && f.status !== "RESOLVED"
  );
  if (brokenPromises.length > 0) {
    const names = Array.from(new Set(brokenPromises.map((f) => f.customerName))).slice(0, 3);
    recs.push({
      id: "chase-broken-promises",
      text: `Call ${names.join(", ")}${brokenPromises.length > names.length ? ` and ${brokenPromises.length - names.length} other${brokenPromises.length - names.length > 1 ? "s" : ""}` : ""} first — their promised payment date has already passed.`,
    });
  }

  const topRisk = [...customers]
    .filter((c) => c.riskTier === "HIGH")
    .sort((a, b) => b.riskScore - a.riskScore)
    .slice(0, 3);
  if (topRisk.length > 0) {
    recs.push({
      id: "high-risk-customers",
      text: `Review your highest-risk accounts: ${topRisk.map((c) => `${c.businessName} (score ${c.riskScore})`).join(", ")}.`,
    });
  }

  if (concentration.top.length > 0 && concentration.top[0].pct >= 25) {
    recs.push({
      id: "concentration-action",
      text: `${concentration.top[0].name} makes up a large share of your receivables — consider tighter credit terms or a dedicated account owner.`,
    });
  }

  const staleFollowUps = followUps.filter(
    (f) => ["PENDING", "SCHEDULED"].includes(f.status) && daysBetween(f.lastContactAt ?? f.createdAt, new Date(nowMs)) >= 14
  );
  if (staleFollowUps.length > 0) {
    recs.push({
      id: "clear-stale-followups",
      text: `${staleFollowUps.length} pending follow-up${staleFollowUps.length > 1 ? "s" : ""} ${staleFollowUps.length > 1 ? "haven't" : "hasn't"} been touched in 2+ weeks — reassign or close ${staleFollowUps.length > 1 ? "them" : "it"} out.`,
    });
  }

  const idleDisputes = disputes.filter(
    (d) => ["OPEN", "UNDER_REVIEW", "AWAITING_CUSTOMER"].includes(d.status) && daysBetween(d.createdAt, new Date(nowMs)) >= 7
  );
  if (idleDisputes.length > 0) {
    recs.push({
      id: "resolve-idle-disputes",
      text: `${idleDisputes.length} dispute${idleDisputes.length > 1 ? "s" : ""} ${idleDisputes.length > 1 ? "have" : "has"} sat open for a week or more — resolving ${idleDisputes.length > 1 ? "them" : "it"} unblocks the related payment${idleDisputes.length > 1 ? "s" : ""}.`,
    });
  }

  if (recs.length === 0) {
    recs.push({ id: "steady", text: "Receivables are in good shape — keep up the current follow-up cadence." });
  }

  return recs;
}

// Lighter-weight version for the Dashboard Overview page, which doesn't
// load the full customers/disputes record lists — only ageing buckets
// (from /api/reports/summary), the follow-ups list (already fetched for
// the task list) and dispute status counts (also already returned by
// /api/reports/summary, just previously unused).
export function generateDashboardAlerts(args: {
  ageing: AgeingBucket[];
  followUps: FollowUpRow[];
  disputeStatusCounts: { status: string; count: number }[];
  nowMs: number;
}): Alert[] {
  const { ageing, followUps, disputeStatusCounts, nowMs } = args;
  const alerts: Alert[] = [];

  const over60 = ageing.find((b) => b.label === "60+ days")?.amount ?? 0;
  const totalAcrossBuckets = ageing.reduce((s, b) => s + b.amount, 0);
  if (over60 > 0 && totalAcrossBuckets > 0) {
    const pct = (over60 / totalAcrossBuckets) * 100;
    if (pct >= 8) {
      alerts.push({
        id: "ageing-60",
        severity: pct >= 25 ? "error" : "warning",
        text: `${formatINR(over60, { compact: true })} (${pct.toFixed(0)}% of receivables) is more than 60 days overdue.`,
      });
    }
  }

  const brokenPromises = followUps.filter(
    (f) => f.promiseToPayDate && new Date(f.promiseToPayDate).getTime() < nowMs && f.status !== "RESOLVED"
  );
  if (brokenPromises.length > 0) {
    alerts.push({
      id: "broken-promises",
      severity: "error",
      text: `${brokenPromises.length} customer${brokenPromises.length > 1 ? "s" : ""} missed their promised payment date.`,
    });
  }

  const escalated = followUps.filter((f) => f.status === "ESCALATED");
  if (escalated.length > 0) {
    alerts.push({
      id: "escalated",
      severity: "error",
      text: `${escalated.length} follow-up${escalated.length > 1 ? "s are" : " is"} marked Escalated.`,
    });
  }

  const staleFollowUps = followUps.filter(
    (f) => ["PENDING", "SCHEDULED"].includes(f.status) && daysBetween(f.lastContactAt ?? f.createdAt, new Date(nowMs)) >= 14
  );
  if (staleFollowUps.length > 0) {
    alerts.push({
      id: "stale-followups",
      severity: "warning",
      text: `${staleFollowUps.length} pending follow-up${staleFollowUps.length > 1 ? "s haven't" : " hasn't"} been touched in 14+ days.`,
    });
  }

  const openDisputeCount = disputeStatusCounts
    .filter((d) => d.status !== "RESOLVED" && d.status !== "REJECTED")
    .reduce((s, d) => s + d.count, 0);
  if (openDisputeCount > 0) {
    alerts.push({
      id: "open-disputes",
      severity: "warning",
      text: `${openDisputeCount} dispute${openDisputeCount > 1 ? "s are" : " is"} still open.`,
    });
  }

  if (alerts.length === 0) {
    alerts.push({ id: "healthy", severity: "info", text: "No urgent issues right now — receivables look healthy." });
  }

  return alerts;
}
