"use client";

import { useEffect, useState } from "react";
import {
  Download, Loader2, Users, FileText, Wallet, ShieldAlert, CheckCheck, BarChart3,
  LineChart as LineChartIcon, AlertTriangle, AlertCircle, Info, Lightbulb, TrendingUp,
} from "lucide-react";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid,
} from "recharts";
import Link from "next/link";
import { Lock } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useChartTheme } from "@/components/dashboard/chart-theme";
import { formatINR, formatDate } from "@/lib/utils";
import { downloadCsv } from "@/lib/csv";
import {
  api,
  type InvoiceRow, type CustomerRow, type FollowUpRow, type DisputeRow,
  type RangeReport, type ForecastResult,
} from "@/lib/api-client";
import { DateRangePicker } from "@/components/dashboard/DateRangePicker";
import { MiniStat } from "@/components/dashboard/MiniStat";
import { StatCard } from "@/components/dashboard/StatCard";
import { MetricFilter, ALL_METRICS, type MetricKey } from "@/components/dashboard/MetricFilter";
import { bucketActivity } from "@/lib/report-buckets";
import { presetRange, toDateStr } from "@/lib/date-presets";
import {
  computeKpis, computeAgeing, computeRiskDistribution, computeConcentration,
  generateAlerts, generateRecommendations,
} from "@/lib/report-insights";

const STATUS_COLORS: Record<string, string> = {
  PAID: "#16a34a",
  OVERDUE: "#dc2626",
  UNPAID: "#d97706",
  PARTIALLY_PAID: "#2563eb",
  DISPUTED: "#0f9d8a",
  CANCELLED: "#94a3b8",
};

const AGEING_COLORS: Record<string, string> = {
  "Not Due": "#16a34a",
  "0-15 days": "#2563eb",
  "16-30 days": "#d97706",
  "31-60 days": "#ea580c",
  "60+ days": "#dc2626",
};

const RISK_COLORS: Record<string, string> = { LOW: "#16a34a", MEDIUM: "#d97706", HIGH: "#dc2626" };

export default function ReportsPage() {
  const ct = useChartTheme();
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpRow[]>([]);
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs] = useState(() => Date.now());

  const [range, setRange] = useState(() => {
    const r = presetRange("last30");
    return { start: toDateStr(r.start), end: toDateStr(r.end) };
  });
  const [activity, setActivity] = useState<RangeReport | null>(null);
  const [activityLoading, setActivityLoading] = useState(true);
  const [metrics, setMetrics] = useState<Set<MetricKey>>(new Set(ALL_METRICS));
  const [chartType, setChartType] = useState<"bar" | "line">("bar");
  // Server-verified — never trust a client-side flag for what's actually a
  // Growth/Custom-plan feature (or an active Super Admin grant of it).
  const [advancedAnalyticsEnabled, setAdvancedAnalyticsEnabled] = useState(false);
  const [forecast, setForecast] = useState<ForecastResult | null>(null);

  useEffect(() => {
    Promise.all([
      api.get<InvoiceRow[]>("/api/invoices"),
      api.get<CustomerRow[]>("/api/customers"),
      api.get<FollowUpRow[]>("/api/followups"),
      // Disputes management is a Growth-plan feature (src/lib/subscription.ts);
      // a Free/Starter org gets a 403 here, which must not sink the rest of
      // this page's data via Promise.all — Reports itself stays available.
      api.get<DisputeRow[]>("/api/disputes").catch(() => [] as DisputeRow[]),
      api.get<{ advancedAnalyticsEnabled: boolean }>("/api/subscription"),
    ]).then(([inv, cust, fu, disp, sub]) => {
      setInvoices(inv);
      setCustomers(cust);
      setFollowUps(fu);
      setDisputes(disp);
      setAdvancedAnalyticsEnabled(sub.advancedAnalyticsEnabled);
      setLoading(false);
      if (sub.advancedAnalyticsEnabled) {
        api.get<ForecastResult>("/api/reports/forecast").then(setForecast).catch(() => setForecast(null));
      }
    });
  }, []);

  useEffect(() => {
    setActivityLoading(true);
    api.get<RangeReport>(`/api/reports/range?start=${range.start}&end=${range.end}`).then((r) => {
      setActivity(r);
      setActivityLoading(false);
    });
  }, [range]);

  if (loading) return <Loader2 className="mx-auto mt-20 h-6 w-6 animate-spin text-ink-soft" />;

  // --- everything below is derived live from the fetched records; nothing
  // is hardcoded (spec section 9). ---------------------------------------

  const statusBreakdown = Object.entries(
    invoices.reduce<Record<string, number>>((acc, i) => {
      acc[i.status] = (acc[i.status] ?? 0) + 1;
      return acc;
    }, {})
  ).map(([name, value]) => ({ name, value }));

  const ageing = computeAgeing(invoices, nowMs);
  const ageingTotal = ageing.reduce((s, b) => s + b.amount, 0);
  const over60 = ageing.find((b) => b.label === "60+ days")?.amount ?? 0;
  const over60Pct = ageingTotal > 0 ? (over60 / ageingTotal) * 100 : 0;

  const kpis = computeKpis(invoices, customers, disputes, nowMs);
  const riskDistribution = computeRiskDistribution(customers);
  const concentration = computeConcentration(customers);
  const alerts = generateAlerts({ ageing, kpis, concentration, followUps, disputes, nowMs });
  const recommendations = generateRecommendations({ ageing, customers, followUps, disputes, concentration, nowMs });

  const topOverdue = [...customers]
    .filter((c) => c.totalOverdue > 0)
    .sort((a, b) => b.totalOverdue - a.totalOverdue)
    .slice(0, 10);

  const overdueInvoiceRows = invoices.filter((i) => i.status === "OVERDUE");
  const paidInvoiceRows = invoices.filter((i) => i.allocated > 0);
  const pendingFollowUpCount = followUps.filter((f) => ["PENDING", "SCHEDULED", "ESCALATED"].includes(f.status)).length;
  const openDisputeRows = disputes.filter((d) => !["RESOLVED", "REJECTED"].includes(d.status));

  const reports = [
    {
      title: "Receivables Ageing Report",
      desc: "Outstanding amount grouped by ageing bucket.",
      insight:
        over60 > 0
          ? `${over60Pct.toFixed(0)}% of receivables (${formatINR(over60, { compact: true })}) are 60+ days overdue.`
          : "No receivables are 60+ days overdue right now.",
      rows: ageing.map((b) => ({ Bucket: b.label, "Outstanding Amount": b.amount })),
      filename: "ageing-report.csv",
    },
    {
      title: "Customer Outstanding Report",
      desc: "Outstanding and overdue balance per customer.",
      insight:
        concentration.top.length > 0
          ? `Top 5 customers make up ${concentration.top5Pct.toFixed(0)}% of total outstanding.`
          : "No outstanding balances right now.",
      rows: customers.map((c) => ({
        Customer: c.businessName,
        City: c.city ?? "",
        Outstanding: c.totalOutstanding,
        Overdue: c.totalOverdue,
      })),
      filename: "customer-outstanding-report.csv",
    },
    {
      title: "Overdue Invoice Report",
      desc: "All invoices currently in overdue status.",
      insight: `${overdueInvoiceRows.length} invoice${overdueInvoiceRows.length === 1 ? "" : "s"} overdue, totaling ${formatINR(
        overdueInvoiceRows.reduce((s, i) => s + i.outstanding, 0),
        { compact: true }
      )}.`,
      rows: overdueInvoiceRows.map((i) => ({
        "Invoice #": i.invoiceNumber,
        Customer: i.customerName,
        "Due Date": i.dueDate.slice(0, 10),
        Outstanding: i.outstanding,
      })),
      filename: "overdue-invoice-report.csv",
    },
    {
      title: "Payment Tracking Report",
      desc: "Paid and partially paid invoices with amounts.",
      insight: `${paidInvoiceRows.length} invoice${paidInvoiceRows.length === 1 ? "" : "s"} have received at least partial payment.`,
      rows: paidInvoiceRows.map((i) => ({
        "Invoice #": i.invoiceNumber,
        Customer: i.customerName,
        "Amount Paid": i.allocated,
        Status: i.status,
      })),
      filename: "payment-tracking-report.csv",
    },
    {
      title: "Follow-up Activity Report",
      desc: "All logged follow-up activity by customer and channel.",
      insight: `${pendingFollowUpCount} follow-up${pendingFollowUpCount === 1 ? "" : "s"} still need action.`,
      rows: followUps.map((f) => ({
        Customer: f.customerName,
        Channel: f.channel,
        Status: f.status,
        "Last Contact": f.lastContactAt?.slice(0, 10) ?? "",
      })),
      filename: "followup-activity-report.csv",
    },
    {
      title: "Dispute Report",
      desc: "All logged disputes with category and status.",
      insight:
        disputes.length > 0
          ? `${openDisputeRows.length} of ${disputes.length} dispute${disputes.length === 1 ? "" : "s"} still open.`
          : "No disputes logged yet.",
      rows: disputes.map((d) => ({
        "Invoice #": d.invoiceNumber,
        Customer: d.customerName,
        Category: d.category,
        Status: d.status,
        "Raised Date": d.createdAt.slice(0, 10),
      })),
      filename: "dispute-report.csv",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard icon={Wallet} label="Total Outstanding" value={formatINR(kpis.totalOutstanding, { compact: true })} tone="navy" />
        <StatCard icon={AlertTriangle} label="Total Overdue" value={formatINR(kpis.totalOverdue, { compact: true })} tone="error" />
        <StatCard
          icon={TrendingUp}
          label="Collection Rate"
          value={`${kpis.collectionRate.toFixed(0)}%`}
          tone={kpis.collectionRate >= 80 ? "success" : kpis.collectionRate >= 50 ? "warning" : "error"}
        />
        <StatCard
          icon={AlertCircle}
          label="Avg. Days Overdue"
          value={kpis.avgDaysOverdue > 0 ? `${kpis.avgDaysOverdue.toFixed(0)}d` : "—"}
          tone={kpis.avgDaysOverdue >= 30 ? "error" : kpis.avgDaysOverdue > 0 ? "warning" : "success"}
        />
        <StatCard
          icon={ShieldAlert}
          label="High-Risk Customers"
          value={String(kpis.highRiskCount)}
          tone={kpis.highRiskCount > 0 ? "error" : "success"}
        />
        <StatCard
          icon={FileText}
          label="Open Disputes"
          value={String(kpis.openDisputes)}
          tone={kpis.openDisputes > 0 ? "warning" : "success"}
        />
      </div>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Alerts</h2></CardHeader>
        <CardBody className="space-y-2">
          {alerts.map((a) => (
            <div
              key={a.id}
              className={`flex items-start gap-2.5 rounded-lg border p-3 text-sm ${
                a.severity === "error"
                  ? "border-red-100 bg-red-50 text-error"
                  : a.severity === "warning"
                  ? "border-amber-100 bg-amber-50 text-warning"
                  : "border-border bg-bg text-ink-soft"
              }`}
            >
              {a.severity === "info" ? (
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{a.text}</span>
            </div>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold text-ink">Business Activity</h2>
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-lg border border-border p-0.5">
                <button
                  type="button"
                  onClick={() => setChartType("bar")}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                    chartType === "bar" ? "bg-blue text-white" : "text-ink-soft hover:bg-bg"
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5" /> Bar
                </button>
                <button
                  type="button"
                  onClick={() => setChartType("line")}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                    chartType === "line" ? "bg-blue text-white" : "text-ink-soft hover:bg-bg"
                  }`}
                >
                  <LineChartIcon className="h-3.5 w-3.5" /> Line
                </button>
              </div>
              <DateRangePicker start={range.start} end={range.end} onChange={(start, end) => setRange({ start, end })} />
            </div>
          </div>
          <MetricFilter selected={metrics} onChange={setMetrics} />
        </CardHeader>
        <CardBody>
          {activityLoading || !activity ? (
            <Loader2 className="mx-auto my-10 h-5 w-5 animate-spin text-ink-soft" />
          ) : metrics.size === 0 ? (
            <p className="py-8 text-center text-sm text-ink-soft">Pick at least one metric above to see its chart.</p>
          ) : (
            <div className="space-y-6">
              <p className="text-xs text-ink-soft">{activity.daily.length} day(s) &middot; read live from your own records</p>

              <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
                {metrics.has("newCustomers") && (
                  <MiniStat icon={Users} tone="navy" label="New Customers" value={String(activity.totals.newCustomers)} />
                )}
                {metrics.has("invoicesCreated") && (
                  <MiniStat icon={FileText} tone="warning" label="Invoices Created" value={String(activity.totals.invoicesCreated)} />
                )}
                {metrics.has("paymentsReceived") && (
                  <MiniStat
                    icon={Wallet}
                    tone="success"
                    label="Payments Received"
                    value={`${formatINR(activity.totals.paymentsReceivedAmount, { compact: true })} (${activity.totals.paymentsReceivedCount})`}
                  />
                )}
                {metrics.has("disputesRaised") && (
                  <MiniStat icon={ShieldAlert} tone="error" label="Disputes Raised" value={String(activity.totals.disputesRaised)} />
                )}
                {metrics.has("reconciliations") && (
                  <MiniStat icon={CheckCheck} tone="navy" label="Reconciliations" value={String(activity.totals.reconciliationsCount)} />
                )}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                {(metrics.has("newCustomers") || metrics.has("invoicesCreated") || metrics.has("disputesRaised") || metrics.has("reconciliations")) && (
                  <div>
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-soft">Activity Counts</p>
                    <ResponsiveContainer width="100%" height={220}>
                      {chartType === "line" ? (
                        <LineChart data={bucketActivity(activity.daily)}>
                          <CartesianGrid stroke={ct.grid} strokeDasharray="3 3" vertical={false} />
                          <XAxis stroke={ct.axis} dataKey="label" fontSize={11} interval="preserveStartEnd" />
                          <YAxis stroke={ct.axis} fontSize={11} allowDecimals={false} />
                          <Tooltip {...ct.tooltip} />
                          <Legend wrapperStyle={ct.legend} />
                          {metrics.has("newCustomers") && (
                            <Line type="monotone" dataKey="newCustomers" name="New Customers" stroke="#2563eb" strokeWidth={2} dot={false} />
                          )}
                          {metrics.has("invoicesCreated") && (
                            <Line type="monotone" dataKey="invoicesCreated" name="Invoices Created" stroke="#d97706" strokeWidth={2} dot={false} />
                          )}
                          {metrics.has("disputesRaised") && (
                            <Line type="monotone" dataKey="disputesRaised" name="Disputes Raised" stroke="#dc2626" strokeWidth={2} dot={false} />
                          )}
                          {metrics.has("reconciliations") && (
                            <Line type="monotone" dataKey="reconciliationsCount" name="Reconciliations" stroke="#0891b2" strokeWidth={2} dot={false} />
                          )}
                        </LineChart>
                      ) : (
                        <BarChart data={bucketActivity(activity.daily)}>
                          <CartesianGrid stroke={ct.grid} strokeDasharray="3 3" vertical={false} />
                          <XAxis stroke={ct.axis} dataKey="label" fontSize={11} interval="preserveStartEnd" />
                          <YAxis stroke={ct.axis} fontSize={11} allowDecimals={false} />
                          <Tooltip {...ct.tooltip} />
                          <Legend wrapperStyle={ct.legend} />
                          {metrics.has("newCustomers") && (
                            <Bar dataKey="newCustomers" name="New Customers" fill="#2563eb" radius={[3, 3, 0, 0]} />
                          )}
                          {metrics.has("invoicesCreated") && (
                            <Bar dataKey="invoicesCreated" name="Invoices Created" fill="#d97706" radius={[3, 3, 0, 0]} />
                          )}
                          {metrics.has("disputesRaised") && (
                            <Bar dataKey="disputesRaised" name="Disputes Raised" fill="#dc2626" radius={[3, 3, 0, 0]} />
                          )}
                          {metrics.has("reconciliations") && (
                            <Bar dataKey="reconciliationsCount" name="Reconciliations" fill="#0891b2" radius={[3, 3, 0, 0]} />
                          )}
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                )}
                {metrics.has("paymentsReceived") && (
                  <div>
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-soft">Payments Received</p>
                    <ResponsiveContainer width="100%" height={220}>
                      {chartType === "line" ? (
                        <LineChart data={bucketActivity(activity.daily)}>
                          <CartesianGrid stroke={ct.grid} strokeDasharray="3 3" vertical={false} />
                          <XAxis stroke={ct.axis} dataKey="label" fontSize={11} interval="preserveStartEnd" />
                          <YAxis stroke={ct.axis} fontSize={11} tickFormatter={(v) => formatINR(v, { compact: true })} />
                          <Tooltip {...ct.tooltip} formatter={(v) => formatINR(Number(v))} />
                          <Line type="monotone" dataKey="paymentsReceivedAmount" name="Payments Received" stroke="#16a34a" strokeWidth={2} dot={false} />
                        </LineChart>
                      ) : (
                        <BarChart data={bucketActivity(activity.daily)}>
                          <CartesianGrid stroke={ct.grid} strokeDasharray="3 3" vertical={false} />
                          <XAxis stroke={ct.axis} dataKey="label" fontSize={11} interval="preserveStartEnd" />
                          <YAxis stroke={ct.axis} fontSize={11} tickFormatter={(v) => formatINR(v, { compact: true })} />
                          <Tooltip {...ct.tooltip} formatter={(v) => formatINR(Number(v))} />
                          <Bar dataKey="paymentsReceivedAmount" name="Payments Received" fill="#16a34a" radius={[3, 3, 0, 0]} />
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><h2 className="font-semibold text-ink">Ageing Analysis</h2></CardHeader>
          <CardBody>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={ageing}>
                <CartesianGrid stroke={ct.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis stroke={ct.axis} dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis stroke={ct.axis} tickFormatter={(v) => formatINR(v, { compact: true })} tick={{ fontSize: 11 }} width={60} />
                <Tooltip {...ct.tooltip} formatter={(v) => formatINR(Number(v))} />
                <Bar dataKey="amount" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                  {ageing.map((b) => (
                    <Cell key={b.label} fill={AGEING_COLORS[b.label] ?? "#94a3b8"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <p className="mt-3 rounded-lg bg-bg p-3 text-sm text-ink-soft">
              {over60 > 0
                ? <>Of {formatINR(ageingTotal, { compact: true })} in open receivables, <strong className="text-error">{over60Pct.toFixed(0)}%</strong> ({formatINR(over60, { compact: true })}) is sitting 60+ days overdue — the bucket least likely to be collected without direct follow-up.</>
                : "No receivables are in the 60+ day bucket right now — ageing looks healthy."}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader><h2 className="font-semibold text-ink">Customer Risk &amp; Concentration</h2></CardHeader>
          {!advancedAnalyticsEnabled ? (
            <CardBody className="flex flex-col items-center justify-center gap-2 py-10 text-center">
              <Lock className="h-6 w-6 text-ink-soft" />
              <p className="text-sm font-medium text-ink">Advanced Analytics is a Growth-plan feature</p>
              <p className="max-w-xs text-xs text-ink-soft">
                Customer risk tiers and outstanding concentration unlock on Growth, or with a temporary grant from DuesPilot.
              </p>
              <Link href="/dashboard/billing" className="mt-1 text-xs font-semibold text-blue hover:underline">
                View plans →
              </Link>
            </CardBody>
          ) : (
          <CardBody className="space-y-5">
            <div className="flex items-center gap-4">
              <ResponsiveContainer width={140} height={140}>
                <PieChart>
                  <Pie data={riskDistribution} dataKey="count" nameKey="tier" innerRadius={38} outerRadius={60} paddingAngle={2} isAnimationActive={false}>
                    {riskDistribution.map((r) => (
                      <Cell key={r.tier} fill={RISK_COLORS[r.tier]} />
                    ))}
                  </Pie>
                  <Tooltip {...ct.tooltip} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-1.5">
                {riskDistribution.map((r) => (
                  <div key={r.tier} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-ink-soft">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: RISK_COLORS[r.tier] }} />
                      {r.tier.charAt(0) + r.tier.slice(1).toLowerCase()} risk
                    </span>
                    <span className="font-medium text-ink">{r.count}</span>
                  </div>
                ))}
              </div>
            </div>

            {concentration.top.length > 0 && (
              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">Top 5 by outstanding</p>
                {concentration.top.map((c) => (
                  <div key={c.customerId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs text-ink-soft">
                      <span className="truncate text-ink">{c.name}</span>
                      <span>{formatINR(c.amount, { compact: true })} &middot; {c.pct.toFixed(0)}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg">
                      <div className="h-full rounded-full bg-blue" style={{ width: `${Math.min(c.pct, 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Expected Collection Forecast</h2></CardHeader>
        {!advancedAnalyticsEnabled ? (
          <CardBody className="flex flex-col items-center justify-center gap-2 py-10 text-center">
            <Lock className="h-6 w-6 text-ink-soft" />
            <p className="text-sm font-medium text-ink">Cash flow forecast is a Growth-plan feature</p>
            <Link href="/dashboard/billing" className="mt-1 text-xs font-semibold text-blue hover:underline">
              View plans →
            </Link>
          </CardBody>
        ) : !forecast ? (
          <CardBody className="py-10 text-center text-sm text-ink-soft">
            <Loader2 className="mx-auto h-5 w-5 animate-spin" />
          </CardBody>
        ) : (
          <CardBody className="space-y-5">
            <p className="text-sm text-ink-soft">
              Rule-based estimate — not AI — built from real invoices due, each customer&rsquo;s own on-time payment
              history, and open promise-to-pay commitments. Best case assumes everything due in the window is
              collected; conservative weights it by what this organization has actually collected on time before.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">Expected within 7 days</p>
                <p className="mt-1 text-2xl font-bold text-ink">{formatINR(forecast.expected7Days.conservative, { compact: true })}</p>
                <p className="mt-0.5 text-xs text-ink-soft">
                  Best case {formatINR(forecast.expected7Days.bestCase, { compact: true })} of {formatINR(forecast.dueWithin7Days, { compact: true })} due
                </p>
              </div>
              <div className="rounded-xl border border-border p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">Expected within 30 days</p>
                <p className="mt-1 text-2xl font-bold text-ink">{formatINR(forecast.expected30Days.conservative, { compact: true })}</p>
                <p className="mt-0.5 text-xs text-ink-soft">
                  Best case {formatINR(forecast.expected30Days.bestCase, { compact: true })} of {formatINR(forecast.dueWithin30Days, { compact: true })} due
                </p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 border-t border-border pt-4 text-sm">
              <div>
                <p className="text-ink-soft">Total outstanding</p>
                <p className="font-semibold text-ink">{formatINR(forecast.totalOutstanding, { compact: true })}</p>
              </div>
              <div>
                <p className="text-ink-soft">Delayed exposure (30+ days)</p>
                <p className="font-semibold text-error">{formatINR(forecast.delayedExposure, { compact: true })}</p>
              </div>
              <div>
                <p className="text-ink-soft">High-risk receivables</p>
                <p className="font-semibold text-error">{formatINR(forecast.highRiskReceivables, { compact: true })}</p>
              </div>
            </div>
          </CardBody>
        )}
      </Card>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Recommended Actions</h2></CardHeader>
        <CardBody className="space-y-2.5">
          {recommendations.map((r, idx) => (
            <div key={r.id} className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-light text-xs font-semibold text-blue">
                {idx + 1}
              </span>
              <span className="text-ink">{r.text}</span>
            </div>
          ))}
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><h2 className="font-semibold text-ink">Invoice Status Breakdown</h2></CardHeader>
          <CardBody>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={statusBreakdown} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2} isAnimationActive={false}>
                  {statusBreakdown.map((entry) => (
                    <Cell key={entry.name} fill={STATUS_COLORS[entry.name] ?? "#94a3b8"} />
                  ))}
                </Pie>
                <Tooltip {...ct.tooltip} />
                <Legend wrapperStyle={ct.legend} />
              </PieChart>
            </ResponsiveContainer>
          </CardBody>
        </Card>

        <Card>
          <CardHeader><h2 className="font-semibold text-ink">Top 10 Overdue Customers</h2></CardHeader>
          <CardBody className="max-h-[300px] space-y-2.5 overflow-y-auto scrollbar-thin">
            {topOverdue.length === 0 && <p className="text-sm text-ink-soft">No overdue customers right now.</p>}
            {topOverdue.map((c, idx) => (
              <div key={c.id} className="flex items-center justify-between text-sm">
                <span className="text-ink">{idx + 1}. {c.businessName}</span>
                <span className="font-semibold text-error">{formatINR(c.totalOverdue)}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <div>
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-ink">
          <Lightbulb className="h-4 w-4 text-ink-soft" /> Detailed Reports
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {reports.map((r) => (
            <Card key={r.title} className="flex flex-col p-5">
              <h3 className="font-semibold text-ink">{r.title}</h3>
              <p className="mt-1 text-xs text-ink-soft">{r.desc}</p>
              <p className="mt-3 flex-1 text-sm font-medium text-ink">{r.insight}</p>
              <p className="mt-3 text-xs text-ink-soft">{r.rows.length} rows</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => downloadCsv(r.filename, r.rows as Record<string, string | number>[])}
              >
                <Download className="h-4 w-4" /> Export CSV
              </Button>
            </Card>
          ))}
        </div>
      </div>
      <p className="text-xs text-ink-soft">Reports generated: {formatDate(new Date().toISOString())} &middot; computed live from stored records.</p>
    </div>
  );
}
