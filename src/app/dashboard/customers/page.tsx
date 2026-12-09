"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { formatINR } from "@/lib/utils";
import { customers, customerSummary } from "@/lib/mock-data";

export default function CustomersPage() {
  const [search, setSearch] = useState("");

  const rows = useMemo(() => {
    let list = customers.map((c) => ({ ...c, ...customerSummary(c.id) }));
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((c) => c.company.toLowerCase().includes(q) || c.city.toLowerCase().includes(q));
    }
    return list.sort((a, b) => b.outstanding - a.outstanding);
  }, [search]);

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="relative max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer or city..."
            className="w-full rounded-lg border border-border py-2 pl-9 pr-3 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </div>
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-border bg-bg/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">City</th>
              <th className="px-4 py-3">Payment Terms</th>
              <th className="px-4 py-3 text-right">Invoices</th>
              <th className="px-4 py-3 text-right">Overdue</th>
              <th className="px-4 py-3 text-right">Outstanding</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-b border-border last:border-0 hover:bg-bg/40">
                <td className="px-4 py-3">
                  <Link href={`/dashboard/customers/${c.id}`} className="font-medium text-blue hover:underline">
                    {c.company}
                  </Link>
                  <p className="text-xs text-ink-soft">{c.contactPerson}</p>
                </td>
                <td className="px-4 py-3 text-ink-soft">{c.city}</td>
                <td className="px-4 py-3 text-ink-soft">Net {c.paymentTermsDays}</td>
                <td className="px-4 py-3 text-right text-ink">{c.invoiceCount}</td>
                <td className="px-4 py-3 text-right font-medium text-error">
                  {c.overdue > 0 ? formatINR(c.overdue) : "—"}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-ink">{formatINR(c.outstanding)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
