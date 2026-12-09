"use client";

import { useMemo } from "react";
import { Download } from "lucide-react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { formatINR, formatDate } from "@/lib/utils";
import { customers, outstandingOf, ageingBuckets, topOverdueCustomers } from "@/lib/mock-data";
import { useDashboardData } from "@/components/dashboard/DashboardDataContext";
import { downloadCsv } from "@/lib/csv";

const STATUS_COLORS: Record<string, string> = {
  Paid: "#16a34a",
  Overdue: "#dc2626",
  Unpaid: "#d97706",
  "Partially Paid": "#2563eb",
  Disputed: "#0f9d8a",
  Cancelled: "#94a3b8",
};

export default function ReportsPage() {
  const { invoices, followUps, disputes } = useDashboardData();

  const statusBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of invoices) map.set(i.status, (map.get(i.status) ?? 0) + 1);
    return [...map.entries()].map(([name, value]) => ({ name, value }));
  }, [invoices]);

  const ageing = ageingBuckets();
  const top = topOverdueCustomers(10);

  const reports = [
    {
      title: "Receivables Ageing Report",
      desc: "Outstanding amount grouped by ageing bucket.",
      rows: ageing.map((a) => ({ Bucket: a.label, "Outstanding Amount": a.amount })),
      filename: "ageing-report.csv",
    },
    {
      title: "Customer Outstanding Report",
      desc: "Outstanding and overdue balance per customer.",
      rows: customers.map((c) => {
        const custInvoices = invoices.filter((i) => i.customerId === c.id);
        const outstanding = custInvoices.reduce((s, i) => s + outstandingOf(i), 0);
        const overdue = custInvoices.filter((i) => i.status === "Overdue").reduce((s, i) => s + outstandingOf(i), 0);
        return { Customer: c.company, City: c.city, Outstanding: outstanding, Overdue: overdue };
      }),
      filename: "customer-outstanding-report.csv",
    },
    {
      title: "Overdue Invoice Report",
      desc: "All invoices currently in overdue status.",
      rows: invoices
        .filter((i) => i.status === "Overdue")
        .map((i) => ({
          "Invoice #": i.invoiceNumber,
          Customer: customers.find((c) => c.id === i.customerId)?.company ?? "",
          "Due Date": i.dueDate,
          Outstanding: outstandingOf(i),
        })),
      filename: "overdue-invoice-report.csv",
    },
    {
      title: "Payment Tracking Report",
      desc: "Paid and partially paid invoices with amounts.",
      rows: invoices
        .filter((i) => i.paidAmount > 0)
        .map((i) => ({
          "Invoice #": i.invoiceNumber,
          Customer: customers.find((c) => c.id === i.customerId)?.company ?? "",
          "Paid Amount": i.paidAmount,
          Status: i.status,
        })),
      filename: "payment-tracking-report.csv",
    },
    {
      title: "Follow-up Activity Report",
      desc: "All logged follow-up activity by customer and channel.",
      rows: followUps.map((f) => ({
        Customer: customers.find((c) => c.id === f.customerId)?.company ?? "",
        Channel: f.channel,
        Status: f.status,
        "Last Contact": f.lastContact,
      })),
      filename: "followup-activity-report.csv",
    },
    {
      title: "Dispute Report",
      desc: "All logged disputes with category and status.",
      rows: disputes.map((d) => ({
        "Invoice ID": d.invoiceId,
        Customer: customers.find((c) => c.id === d.customerId)?.company ?? "",
        Category: d.category,
        Status: d.status,
        "Raised Date": d.raisedDate,
      })),
      filename: "dispute-report.csv",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h2 className="font-semibold text-ink">Invoice Status Breakdown</h2>
          </CardHeader>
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
          <CardHeader>
            <h2 className="font-semibold text-ink">Top 10 Overdue Customers</h2>
          </CardHeader>
          <CardBody className="max-h-[300px] space-y-2.5 overflow-y-auto scrollbar-thin">
            {top.map((c, idx) => (
              <div key={c.customer.id} className="flex items-center justify-between text-sm">
                <span className="text-ink">{idx + 1}. {c.customer.company}</span>
                <span className="font-semibold text-error">{formatINR(c.amount)}</span>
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
      <p className="text-xs text-ink-soft">Reports generated: {formatDate(new Date())} &middot; based on demo data.</p>
    </div>
  );
}
