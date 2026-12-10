"use client";

import { useEffect, useState } from "react";
import { Download, Loader2, Users, FileText, Wallet, ShieldAlert, CheckCheck, BarChart3, LineChart as LineChartIcon } from "lucide-react";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid,
} from "recharts";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { formatINR, formatDate } from "@/lib/utils";
import { downloadCsv } from "@/lib/csv";
import {
  api,
  type InvoiceRow, type CustomerRow, type FollowUpRow, type DisputeRow,
  type RangeReport,
} from "@/lib/api-client";
import { DateRangePicker } from "@/components/dashboard/DateRangePicker";
import { MiniStat } from "@/components/dashboard/MiniStat";
import { MetricFilter, ALL_METRICS, type MetricKey } from "@/components/dashboard/MetricFilter";
import { bucketActivity } from "@/lib/report-buckets";
import { presetRange, toDateStr } from "@/lib/date-presets";

const STATUS_COLORS: Record<string, string> = {
  PAID: "#16a34a",
  OVERDUE: "#dc2626",
  UNPAID: "#d97706",
  PARTIALLY_PAID: "#2563eb",
  DISPUTED: "#0f9d8a",
  CANCELLED: "#94a3b8",
};

export default function ReportsPage() {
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

  useEffect(() => {
    Promise.all([
      api.get<InvoiceRow[]>("/api/invoices"),
      api.get<CustomerRow[]>("/api/customers"),
      api.get<FollowUpRow[]>("/api/followups"),
      api.get<DisputeRow[]>("/api/disputes"),
    ]).then(([inv, cust, fu, disp]) => {
      setInvoices(inv);
      setCustomers(cust);
      setFollowUps(fu);
      setDisputes(disp);
      setLoading(false);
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

  const ageingRaw: Record<string, number> = {
    "Not Due": 0, "0-15 days": 0, "16-30 days": 0, "31-60 days": 0, "60+ days": 0,
  };
  const now = nowMs;
  for (const inv of invoices) {
    if (inv.outstanding <= 0 || inv.status === "CANCELLED") continue;
    const dueTime = new Date(inv.dueDate).getTime();
    if (dueTime >= now) { ageingRaw["Not Due"] += inv.outstanding; continue; }
    const overdueDays = Math.round((now - dueTime) / 86400000);
    if (overdueDays <= 15) ageingRaw["0-15 days"] += inv.outstanding;
    else if (overdueDays <= 30) ageingRaw["16-30 days"] += inv.outstanding;
    else if (overdueDays <= 60) ageingRaw["31-60 days"] += inv.outstanding;
    else ageingRaw["60+ days"] += inv.outstanding;
  }

  const topOverdue = [...customers]
    .filter((c) => c.totalOverdue > 0)
    .sort((a, b) => b.totalOverdue - a.totalOverdue)
    .slice(0, 10);

  const reports = [
    {
      title: "Receivables Ageing Report",
      desc: "Outstanding amount grouped by ageing bucket.",
      rows: Object.entries(ageingRaw).map(([Bucket, Amount]) => ({ Bucket, "Outstanding Amount": Amount })),
      filename: "ageing-report.csv",
    },
    {
      title: "Customer Outstanding Report",
      desc: "Outstanding and overdue balance per customer.",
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
      rows: invoices
        .filter((i) => i.status === "OVERDUE")
        .map((i) => ({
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
      rows: invoices
        .filter((i) => i.allocated > 0)
        .map((i) => ({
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
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="label" fontSize={11} interval="preserveStartEnd" />
                          <YAxis fontSize={11} allowDecimals={false} />
                          <Tooltip />
                          <Legend />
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
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="label" fontSize={11} interval="preserveStartEnd" />
                          <YAxis fontSize={11} allowDecimals={false} />
                          <Tooltip />
                          <Legend />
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
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="label" fontSize={11} interval="preserveStartEnd" />
                          <YAxis fontSize={11} tickFormatter={(v) => formatINR(v, { compact: true })} />
                          <Tooltip formatter={(v) => formatINR(Number(v))} />
                          <Line type="monotone" dataKey="paymentsReceivedAmount" name="Payments Received" stroke="#16a34a" strokeWidth={2} dot={false} />
                        </LineChart>
                      ) : (
                        <BarChart data={bucketActivity(activity.daily)}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="label" fontSize={11} interval="preserveStartEnd" />
                          <YAxis fontSize={11} tickFormatter={(v) => formatINR(v, { compact: true })} />
                          <Tooltip formatter={(v) => formatINR(Number(v))} />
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
          <CardHeader><h2 className="font-semibold text-ink">Invoice Status Breakdown</h2></CardHeader>
          <CardBody>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={statusBreakdown} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2} isAnimationActive={false}>
                  {statusBreakdown.map((entry) => (
                    <Cell key={entry.name} fill={STATUS_COLORS[entry.name] ?? "#94a3b8"} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {reports.map((r) => (
          <Card key={r.title} className="flex flex-col p-5">
            <h3 className="font-semibold text-ink">{r.title}</h3>
            <p className="mt-1 flex-1 text-xs text-ink-soft">{r.desc}</p>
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
      <p className="text-xs text-ink-soft">Reports generated: {formatDate(new Date().toISOString())} &middot; computed live from stored records.</p>
    </div>
  );
}
