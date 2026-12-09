import { formatINR } from "@/lib/utils";
import { ageingBuckets, topOverdueCustomers, totals } from "@/lib/mock-data";
import { DemoDataNote } from "./DemoDataNote";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";

export function DashboardMock() {
  const t = totals();
  const ageing = ageingBuckets();
  const top = topOverdueCustomers(4);
  const maxAgeing = Math.max(...ageing.map((a) => a.amount), 1);

  return (
    <div className="w-full rounded-2xl border border-border bg-white p-4 shadow-xl shadow-navy/10 sm:p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Receivables Overview</p>
          <p className="text-sm text-ink-soft">Shree Industries Pvt. Ltd.</p>
        </div>
        <DemoDataNote />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Total Outstanding" value={formatINR(t.totalOutstanding, { compact: true })} tone="navy" />
        <Tile label="Overdue" value={formatINR(t.overdueAmount, { compact: true })} tone="error" trend="up" />
        <Tile label="Due This Week" value={formatINR(t.dueThisWeek, { compact: true })} tone="warning" />
        <Tile label="Collected (30d)" value={formatINR(t.paidThisMonth, { compact: true })} tone="success" trend="down" good />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-border p-3 lg:col-span-3">
          <p className="text-xs font-semibold text-ink-soft">Invoice Ageing</p>
          <div className="mt-3 space-y-2.5">
            {ageing.map((b) => (
              <div key={b.label} className="flex items-center gap-2">
                <span className="w-20 shrink-0 text-[11px] text-ink-soft">{b.label}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-bg">
                  <div
                    className="h-full rounded-full bg-blue"
                    style={{ width: `${Math.max((b.amount / maxAgeing) * 100, 3)}%` }}
                  />
                </div>
                <span className="w-16 shrink-0 text-right text-[11px] font-medium text-ink">
                  {formatINR(b.amount, { compact: true })}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-border p-3 lg:col-span-2">
          <p className="text-xs font-semibold text-ink-soft">Top Overdue Customers</p>
          <div className="mt-3 space-y-2.5">
            {top.map((c) => (
              <div key={c.customer.id} className="flex items-center justify-between text-xs">
                <span className="truncate text-ink">{c.customer.company}</span>
                <span className="shrink-0 font-semibold text-error">{formatINR(c.amount, { compact: true })}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Tile({
  label,
  value,
  tone,
  trend,
  good,
}: {
  label: string;
  value: string;
  tone: "navy" | "error" | "warning" | "success";
  trend?: "up" | "down";
  good?: boolean;
}) {
  const toneClasses: Record<string, string> = {
    navy: "text-navy",
    error: "text-error",
    warning: "text-warning",
    success: "text-success",
  };
  return (
    <div className="rounded-xl border border-border bg-bg/60 p-3">
      <p className="text-[11px] text-ink-soft">{label}</p>
      <div className="mt-1 flex items-center gap-1">
        <p className={`text-lg font-bold ${toneClasses[tone]}`}>{value}</p>
        {trend && (
          <span className={good ? "text-success" : "text-error"}>
            {trend === "up" ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
          </span>
        )}
      </div>
    </div>
  );
}
