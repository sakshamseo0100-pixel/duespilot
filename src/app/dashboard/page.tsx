"use client";

import { useEffect, useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, Legend,
} from "recharts";
import { Wallet, AlertTriangle, CalendarClock, TrendingUp, Loader2, Users, FileText, ShieldAlert, CheckCheck, BarChart3, LineChart as LineChartIcon, ChevronDown } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { useChartTheme } from "@/components/dashboard/chart-theme";
import { formatINR, formatDate } from "@/lib/utils";
import { api, type FollowUpRow, type RangeReport } from "@/lib/api-client";
import { OnboardingChecklist } from "@/components/dashboard/OnboardingChecklist";
import { CallListCard } from "@/components/dashboard/CallListCard";
import { DateRangePicker } from "@/components/dashboard/DateRangePicker";
import { MiniStat } from "@/components/dashboard/MiniStat";
import { StatCard } from "@/components/dashboard/StatCard";
import { MetricFilter, ALL_METRICS, type MetricKey } from "@/components/dashboard/MetricFilter";
import { bucketActivity } from "@/lib/report-buckets";
import { presetRange, toDateStr, type PresetKey } from "@/lib/date-presets";
import { generateDashboardAlerts } from "@/lib/report-insights";
import { AlertCircle, Info } from "lucide-react";
import { useSession } from "@/components/dashboard/SessionContext";
import { QuickRangePills } from "@/components/dashboard/QuickRangePills";
import { timeOfDayGreeting, firstName } from "@/lib/utils";
import { getFestiveSeason, FESTIVE_COPY } from "@/lib/festive";
import { TreePine, Sparkles as SparklesIcon } from "lucide-react";

type Summary = {
  totals: { totalOutstanding: number; overdueAmount: number; dueThisWeek: number; paidLast30Days: number };
  ageingBuckets: { label: string; amount: number }[];
  topOverdueCustomers: { customerId: string; name: string; amount: number }[];
  monthlyTrend: { month: string; invoiced: number; collected: number }[];
  disputeSummary: { status: string; count: number }[];
};

type ActivityItem = { id: string; action: string; entityType: string; detail: string | null; createdAt: string };

export default function OverviewPage() {
  const ct = useChartTheme();
  const session = useSession();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [openTasks, setOpenTasks] = useState<FollowUpRow[]>([]);
  const [allFollowUps, setAllFollowUps] = useState<FollowUpRow[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs] = useState(() => Date.now());
  const [activityOpen, setActivityOpen] = useState(false);

  const [range, setRange] = useState(() => {
    const r = presetRange("last30");
    return { start: toDateStr(r.start), end: toDateStr(r.end) };
  });
  const [activePreset, setActivePreset] = useState<PresetKey | null>("last30");

  function applyQuickRange(key: PresetKey) {
    const r = presetRange(key);
    setRange({ start: toDateStr(r.start), end: toDateStr(r.end) });
    setActivePreset(key);
  }
  const [bizActivity, setBizActivity] = useState<RangeReport | null>(null);
  const [bizLoading, setBizLoading] = useState(true);
  const [metrics, setMetrics] = useState<Set<MetricKey>>(new Set(ALL_METRICS));
  const [chartType, setChartType] = useState<"bar" | "line">("bar");

  useEffect(() => {
    Promise.all([
      api.get<Summary>("/api/reports/summary"),
      api.get<FollowUpRow[]>("/api/followups"),
      api.get<{ users: unknown[]; recentActivity: ActivityItem[] }>("/api/team"),
    ]).then(([sum, followUps, team]) => {
      setSummary(sum);
      setOpenTasks(followUps.filter((f) => ["PENDING", "SCHEDULED", "ESCALATED"].includes(f.status)).slice(0, 6));
      setAllFollowUps(followUps);
      setActivity(team.recentActivity.slice(0, 8));
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    setBizLoading(true);
    api.get<RangeReport>(`/api/reports/range?start=${range.start}&end=${range.end}`).then((r) => {
      setBizActivity(r);
      setBizLoading(false);
    });
  }, [range]);

  if (loading || !summary) return <Loader2 className="mx-auto mt-20 h-6 w-6 animate-spin text-ink-soft" />;

  const t = summary.totals;
  const alerts = generateDashboardAlerts({
    ageing: summary.ageingBuckets,
    followUps: allFollowUps,
    disputeStatusCounts: summary.disputeSummary,
    nowMs,
  });
  const isHealthy = alerts.length === 1 && alerts[0].id === "healthy";
  const festiveSeason = getFestiveSeason();
  const FestiveIcon = festiveSeason === "christmas" ? TreePine : SparklesIcon;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-ink">
            {timeOfDayGreeting()}, {firstName(session.name)}! 👋
          </h2>
          <p className="text-sm text-ink-soft">Here&apos;s what&apos;s happening with your receivables today.</p>
          {/* Small, temporary Christmas / New Year greeting — only shows
              inside the configured festive window (src/lib/festive) and
              reverts to nothing once that window passes. */}
          {festiveSeason && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-festive-green dark:text-festive-gold">
              <FestiveIcon className="h-3.5 w-3.5" />
              {FESTIVE_COPY[festiveSeason].short}
            </p>
          )}
        </div>
        <QuickRangePills active={activePreset} onChange={applyQuickRange} />
      </div>

      <OnboardingChecklist />

      <div data-tour="dashboard-stats" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Wallet} label="Total Receivables" value={formatINR(t.totalOutstanding)} tone="navy" />
        <StatCard icon={AlertTriangle} label="Total Overdue" value={formatINR(t.overdueAmount)} tone="error" />
        <StatCard icon={CalendarClock} label="Due This Week" value={formatINR(t.dueThisWeek)} tone="warning" />
        <StatCard icon={TrendingUp} label="Payments Recorded (30d)" value={formatINR(t.paidLast30Days)} tone="success" />
      </div>

      <CallListCard />

      {!isHealthy && (
        <Card>
          <CardHeader className="flex items-center justify-between">
            <h2 className="font-semibold text-ink">Alerts</h2>
            <a href="/dashboard/reports" className="text-xs text-blue hover:underline">Full breakdown &rarr;</a>
          </CardHeader>
          <CardBody className="space-y-2">
            {alerts.map((a) => (
              <div
                key={a.id}
                className={`flex items-start gap-2.5 rounded-lg border p-3 text-sm ${
                  a.severity === "error"
                    ? "border-red-100 bg-red-50 text-error dark:border-red-500/30 dark:bg-red-500/10"
                    : a.severity === "warning"
                    ? "border-amber-100 bg-amber-50 text-warning dark:border-amber-500/30 dark:bg-amber-500/10"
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
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex items-center justify-between">
            <h2 className="font-semibold text-ink">Invoice Ageing</h2>
            <Badge tone="neutral">Live data</Badge>
          </CardHeader>
          <CardBody>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={summary.ageingBuckets}>
                <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke={ct.axis} />
                <YAxis tickFormatter={(v) => formatINR(v, { compact: true })} tick={{ fontSize: 11 }} stroke={ct.axis} width={60} />
                <Tooltip {...ct.tooltip} formatter={(v) => formatINR(Number(v))} />
                <Bar dataKey="amount" fill="#2563eb" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader><h2 className="font-semibold text-ink">Top Overdue Customers</h2></CardHeader>
          <CardBody className="space-y-3">
            {summary.topOverdueCustomers.length === 0 && <p className="text-sm text-ink-soft">No overdue customers right now.</p>}
            {summary.topOverdueCustomers.map((c) => (
              <div key={c.customerId} className="flex items-center justify-between">
                <p className="truncate text-sm font-medium text-ink">{c.name}</p>
                <span className="shrink-0 text-sm font-semibold text-error">{formatINR(c.amount, { compact: true })}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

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
              <DateRangePicker
                start={range.start}
                end={range.end}
                onChange={(start, end) => {
                  setRange({ start, end });
                  setActivePreset(null);
                }}
              />
            </div>
          </div>
          <MetricFilter selected={metrics} onChange={setMetrics} />
        </CardHeader>
        <CardBody>
          {bizLoading || !bizActivity ? (
            <Loader2 className="mx-auto my-8 h-5 w-5 animate-spin text-ink-soft" />
          ) : metrics.size === 0 ? (
            <p className="py-6 text-center text-sm text-ink-soft">Pick at least one metric above to see its chart.</p>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
                {metrics.has("newCustomers") && (
                  <MiniStat icon={Users} tone="navy" label="New Customers" value={String(bizActivity.totals.newCustomers)} />
                )}
                {metrics.has("invoicesCreated") && (
                  <MiniStat icon={FileText} tone="warning" label="Invoices Created" value={String(bizActivity.totals.invoicesCreated)} />
                )}
                {metrics.has("paymentsReceived") && (
                  <MiniStat
                    icon={TrendingUp}
                    tone="success"
                    label="Payments Received"
                    value={`${formatINR(bizActivity.totals.paymentsReceivedAmount, { compact: true })} (${bizActivity.totals.paymentsReceivedCount})`}
                  />
                )}
                {metrics.has("disputesRaised") && (
                  <MiniStat icon={ShieldAlert} tone="error" label="Disputes Raised" value={String(bizActivity.totals.disputesRaised)} />
                )}
                {metrics.has("reconciliations") && (
                  <MiniStat icon={CheckCheck} tone="navy" label="Reconciliations" value={String(bizActivity.totals.reconciliationsCount)} />
                )}
              </div>
              {(metrics.has("newCustomers") || metrics.has("invoicesCreated") || metrics.has("disputesRaised") || metrics.has("reconciliations")) && (
                <ResponsiveContainer width="100%" height={200}>
                  {chartType === "line" ? (
                    <LineChart data={bucketActivity(bizActivity.daily)}>
                      <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke={ct.axis} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 11 }} stroke={ct.axis} allowDecimals={false} />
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
                    <BarChart data={bucketActivity(bizActivity.daily)}>
                      <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke={ct.axis} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 11 }} stroke={ct.axis} allowDecimals={false} />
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
              )}
              <p className="text-right text-xs text-ink-soft">
                <a href="/dashboard/reports" className="text-blue hover:underline">View full reports &rarr;</a>
              </p>
            </div>
          )}
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader><h2 className="font-semibold text-ink">Invoiced vs Collected (last 6 months)</h2></CardHeader>
          <CardBody>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={summary.monthlyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke={ct.axis} />
                <YAxis tickFormatter={(v) => formatINR(v, { compact: true })} tick={{ fontSize: 11 }} stroke={ct.axis} width={60} />
                <Tooltip {...ct.tooltip} formatter={(v) => formatINR(Number(v))} />
                <Legend wrapperStyle={ct.legend} />
                <Line type="monotone" dataKey="invoiced" name="Invoiced" stroke={ct.ink} strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="collected" name="Collected" stroke="#0f9d8a" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader><h2 className="font-semibold text-ink">Follow-up Task List</h2></CardHeader>
          <CardBody className="space-y-3">
            {openTasks.length === 0 && <p className="text-sm text-ink-soft">No pending follow-up tasks.</p>}
            {openTasks.map((f) => (
              <div key={f.id} className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{f.customerName}</p>
                  <p className="text-xs text-ink-soft">{f.nextAction ?? "—"}</p>
                </div>
                <Badge tone={f.priority === "High" ? "error" : f.priority === "Medium" ? "warning" : "neutral"}>
                  {f.priority}
                </Badge>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card>
        <button
          type="button"
          onClick={() => setActivityOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-2 px-5 py-4 text-left"
          aria-expanded={activityOpen}
        >
          <h2 className="font-semibold text-ink">Recent Activity</h2>
          <span className="flex items-center gap-1.5 text-xs font-medium text-ink-soft">
            {activityOpen ? "Hide" : "Show"} history
            <ChevronDown className={`h-4 w-4 transition-transform duration-150 ${activityOpen ? "rotate-180" : ""}`} />
          </span>
        </button>
        {activityOpen && (
          <CardBody className="space-y-3 border-t border-border pt-4">
            {activity.length === 0 && <p className="text-sm text-ink-soft">No activity recorded yet.</p>}
            {activity.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-4 border-b border-border pb-3 last:border-0 last:pb-0">
                <p className="text-sm text-ink">{a.detail ?? a.action.replace(/\./g, " ")}</p>
                <span className="shrink-0 text-xs text-ink-soft">{formatDate(a.createdAt)}</span>
              </div>
            ))}
          </CardBody>
        )}
      </Card>
    </div>
  );
}
