"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from "recharts";
import { Wallet, AlertTriangle, CalendarClock, TrendingUp } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { formatINR, formatDate } from "@/lib/utils";
import {
  ageingBuckets,
  topOverdueCustomers,
  totals,
  monthlyCollectionTrend,
  recentActivity,
  customers,
} from "@/lib/mock-data";
import { useDashboardData } from "@/components/dashboard/DashboardDataContext";

export default function OverviewPage() {
  const { followUps } = useDashboardData();
  const t = totals();
  const ageing = ageingBuckets();
  const top = topOverdueCustomers(6);
  const trend = monthlyCollectionTrend();
  const activity = recentActivity();
  const openTasks = followUps.filter((f) => f.status === "Scheduled" || f.status === "No Response").slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Wallet} label="Total Receivables" value={formatINR(t.totalOutstanding)} tone="navy" />
        <StatCard icon={AlertTriangle} label="Total Overdue" value={formatINR(t.overdueAmount)} tone="error" />
        <StatCard icon={CalendarClock} label="Due This Week" value={formatINR(t.dueThisWeek)} tone="warning" />
        <StatCard icon={TrendingUp} label="Payments Recorded (30d)" value={formatINR(t.paidThisMonth)} tone="success" />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex items-center justify-between">
            <h2 className="font-semibold text-ink">Invoice Ageing</h2>
            <Badge tone="neutral">Demo data</Badge>
          </CardHeader>
          <CardBody>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={ageing}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e3e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#52627a" />
                <YAxis tickFormatter={(v) => formatINR(v, { compact: true })} tick={{ fontSize: 11 }} stroke="#52627a" width={60} />
                <Tooltip formatter={(v) => formatINR(Number(v))} />
                <Bar dataKey="amount" fill="#2563eb" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <h2 className="font-semibold text-ink">Top Overdue Customers</h2>
          </CardHeader>
          <CardBody className="space-y-3">
            {top.map((c) => (
              <div key={c.customer.id} className="flex items-center justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{c.customer.company}</p>
                  <p className="text-xs text-ink-soft">{c.customer.city}</p>
                </div>
                <span className="shrink-0 text-sm font-semibold text-error">{formatINR(c.amount, { compact: true })}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <h2 className="font-semibold text-ink">Invoiced vs Collected (last 6 months)</h2>
          </CardHeader>
          <CardBody>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e3e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="#52627a" />
                <YAxis tickFormatter={(v) => formatINR(v, { compact: true })} tick={{ fontSize: 11 }} stroke="#52627a" width={60} />
                <Tooltip formatter={(v) => formatINR(Number(v))} />
                <Legend />
                <Line type="monotone" dataKey="invoiced" name="Invoiced" stroke="#10243a" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="collected" name="Collected" stroke="#0f9d8a" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <h2 className="font-semibold text-ink">Follow-up Task List</h2>
          </CardHeader>
          <CardBody className="space-y-3">
            {openTasks.length === 0 && <p className="text-sm text-ink-soft">No pending follow-up tasks.</p>}
            {openTasks.map((f) => {
              const c = customers.find((c) => c.id === f.customerId);
              return (
                <div key={f.id} className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{c?.company}</p>
                    <p className="text-xs text-ink-soft">{f.nextAction}</p>
                  </div>
                  <Badge tone={f.priority === "High" ? "error" : f.priority === "Medium" ? "warning" : "neutral"}>
                    {f.priority}
                  </Badge>
                </div>
              );
            })}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <h2 className="font-semibold text-ink">Recent Activity</h2>
        </CardHeader>
        <CardBody className="space-y-3">
          {activity.map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-4 border-b border-border pb-3 last:border-0 last:pb-0">
              <p className="text-sm text-ink">{a.text}</p>
              <span className="shrink-0 text-xs text-ink-soft">{formatDate(a.time)}</span>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  tone: "navy" | "error" | "warning" | "success";
}) {
  const toneClasses: Record<string, string> = {
    navy: "bg-blue-light text-blue",
    error: "bg-red-50 text-error",
    warning: "bg-amber-50 text-warning",
    success: "bg-green-50 text-success",
  };
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">{label}</p>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${toneClasses[tone]}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-bold text-ink">{value}</p>
    </Card>
  );
}
