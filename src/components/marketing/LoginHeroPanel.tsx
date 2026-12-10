import Link from "next/link";
import { CheckCircle2, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { formatINR } from "@/lib/utils";
import { totals, monthlyCollectionTrend, invoices } from "@/lib/mock-data";

// Dark, full-bleed brand panel for the left half of the login screen.
// Reuses the same real marketing copy and the same illustrative mock-data
// helpers that power the homepage's DashboardMock — so nothing here is a
// new or different claim from the rest of the marketing site.
export function LoginHeroPanel() {
  const t = totals();
  const trend = monthlyCollectionTrend();
  const maxTrend = Math.max(...trend.map((m) => m.collected), 1);
  const trendChangePct = Math.round(((trend[trend.length - 1].collected - trend[0].collected) / trend[0].collected) * 100);

  const previewInvoices = invoices.filter((i) => i.status === "Paid" || i.status === "Overdue").slice(0, 2);

  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden bg-navy px-8 py-10 text-white sm:px-12 sm:py-14">
      <div
        className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-br from-blue/30 via-navy to-navy-dark"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-24 -top-24 -z-10 h-80 w-80 rounded-full bg-blue/20 blur-3xl"
        aria-hidden
      />

      <div>
        <Link href="/" className="flex items-center gap-2.5 font-bold text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-sm backdrop-blur">DP</span>
          <span className="text-lg tracking-tight">DuesPilot</span>
        </Link>

        <h1 className="mt-10 max-w-md text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
          Stop Chasing Payments. Start Managing Receivables.
        </h1>
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/70">
          Track outstanding invoices, automate payment follow-ups and manage disputes — all from one platform
          built for Indian B2B businesses.
        </p>

        <div className="mt-7 space-y-2.5 text-sm text-white/80">
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal" /> No lending, no debt collection</span>
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal" /> Works alongside Tally &amp; Zoho Books</span>
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal" /> Delhi NCR based support</span>
        </div>
      </div>

      {/* Product preview card */}
      <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.06] p-4 shadow-2xl backdrop-blur-sm sm:p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-white/60">Receivables Overview</p>
            <p className="text-sm text-white/80">Shree Industries Pvt. Ltd.</p>
          </div>
          <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide text-white/60">Preview</span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <MiniTile label="Outstanding" value={formatINR(t.totalOutstanding, { compact: true })} />
          <MiniTile label="Overdue" value={formatINR(t.overdueAmount, { compact: true })} tone="warn" />
          <MiniTile label="Collected (30d)" value={formatINR(t.paidThisMonth, { compact: true })} tone="good" />
        </div>

        <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-white/60">Collections trend</p>
            <span className={`flex items-center gap-0.5 text-[11px] font-semibold ${trendChangePct >= 0 ? "text-teal" : "text-red-300"}`}>
              {trendChangePct >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
              {Math.abs(trendChangePct)}% / 6mo
            </span>
          </div>
          <div className="mt-2 flex h-10 items-end gap-1">
            {trend.map((m) => (
              <div key={m.month} className="flex-1 rounded-sm bg-blue/60" style={{ height: `${Math.max((m.collected / maxTrend) * 100, 8)}%` }} />
            ))}
          </div>
        </div>

        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-medium text-white/50">
            <span>Invoice tracking</span>
          </div>
          {previewInvoices.map((inv) => (
            <div key={inv.id} className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-xs">
              <span className="text-white/80">{inv.invoiceNumber}</span>
              <span className="text-white/60">{formatINR(inv.amount, { compact: true })}</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${inv.status === "Paid" ? "bg-teal/20 text-teal" : "bg-amber-400/20 text-amber-300"}`}>
                {inv.status}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[10px] font-medium uppercase tracking-wide text-white/40">
          Illustrative demo data — for product preview only
        </p>
      </div>
    </div>
  );
}

function MiniTile({ label, value, tone }: { label: string; value: string; tone?: "warn" | "good" }) {
  const toneClass = tone === "warn" ? "text-amber-300" : tone === "good" ? "text-teal" : "text-white";
  return (
    <div className="rounded-lg bg-white/[0.04] p-2.5">
      <p className="text-[10px] text-white/50">{label}</p>
      <p className={`mt-0.5 text-sm font-bold ${toneClass}`}>{value}</p>
    </div>
  );
}
