"use client";

import { useEffect, useState } from "react";
import { Download, Loader2, Users, FileText, Wallet } from "lucide-react";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from "recharts";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { formatINR, formatDate } from "@/lib/utils";
import { downloadCsv } from "@/lib/csv";
import {
  api,
  type InvoiceRow, type CustomerRow, type FollowUpRow, type DisputeRow,
  type MonthlyReport,
} from "@/lib/api-client";

function currentMonthValue() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

function MiniStat({
  icon: Icon, label, value, tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  tone: "navy" | "success" | "warning";
}) {
  const toneClasses: Record<string, string> = {
    navy: "bg-blue-light text-blue",
    success: "bg-green-50 text-success",
    warning: "bg-amber-50 text-warning",
  };
  return (
    <div className="flex items-center gap-3 rounded-xl bg-bg p-4">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${toneClasses[tone]}`}>
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">{label}</p>
        <p className="text-lg font-bold text-ink">{value}</p>
      </div>
    </div>
  );
}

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

  const [month, setMonth] = useState(currentMonthValue);
  const [monthly, setMonthly] = useState<MonthlyReport | null>(null);
  const [monthLoading, setMonthLoading] = useState(true);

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
    setMonthLoading(true);
    api.get<MonthlyReport>(`/api/reports/monthly?month=${month}`).then((r) => {
      setMonthly(r);
      setMonthLoading(false);
    });
  }, [month]);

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

  const dayNum = (day: string) => Number(day.slice(8, 10));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-ink">Monthly Activity</h2>
          <input
            type="month"
            value={month}
            max={currentMonthValue()}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="rounded-lg border border-border px-3 py-1.5 text-sm text-ink outline-none focus:border-blue"
          />
        </CardHeader>
        <CardBody>
          {monthLoading || !monthly ? (
            <Loader2 className="mx-auto my-10 h-5 w-5 animate-spin text-ink-soft" />
          ) : (
            <div className="space-y-6">
              <p className="text-xs text-ink-soft">{monthLabel(monthly.month)} &middot; read live from your own records</p>

              <div className="grid gap-3 sm:grid-cols-3">
                <MiniStat icon={Users} tone="navy" label="New Customers" value={String(monthly.totals.newCustomers)} />
                <MiniStat icon={FileText} tone="warning" label="Invoices Created" value={String(monthly.totals.invoicesCreated)} />
                <MiniStat
                  icon={Wallet}
                  tone="success"
                  label="Payments Received"
                  value={`${formatINR(monthly.totals.paymentsReceivedAmount, { compact: true })} (${monthly.totals.paymentsReceivedCount})`}
                />
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div>
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-soft">Customers & Invoices per Day</p>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={monthly.daily.map((d) => ({ ...d, dayNum: dayNum(d.day) }))}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="dayNum" fontSize={11} />
                      <YAxis fontSize={11} allowDecimals={false} />
                      <Tooltip labelFormatter={(d) => `Day ${d}`} />
                      <Legend />
                      <Bar dataKey="newCustomers" name="New Customers" fill="#2563eb" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="invoicesCreated" name="Invoices Created" fill="#d97706" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div>
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-soft">Payments Received per Day</p>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={monthly.daily.map((d) => ({ ...d, dayNum: dayNum(d.day) }))}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="dayNum" fontSize={11} />
                      <YAxis fontSize={11} tickFormatter={(v) => formatINR(v, { compact: true })} />
                      <Tooltip labelFormatter={(d) => `Day ${d}`} formatter={(v) => formatINR(Number(v))} />
                      <Bar dataKey="paymentsReceivedAmount" name="Payments Received" fill="#16a34a" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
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
