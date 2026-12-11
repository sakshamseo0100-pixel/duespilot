"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Search } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { api } from "@/lib/api-client";
import {
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
} from "@/lib/tickets";

type TicketRow = {
  id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  organizationName: string;
  createdByName: string;
  createdByEmail: string;
  assignedToName: string | null;
};

const STATUS_TONE: Record<string, "neutral" | "warning" | "blue" | "success"> = {
  OPEN: "warning",
  IN_PROGRESS: "blue",
  WAITING_FOR_CUSTOMER: "warning",
  RESOLVED: "success",
  CLOSED: "neutral",
};

const PRIORITY_TONE: Record<string, "neutral" | "warning" | "error" | "blue"> = {
  LOW: "neutral",
  MEDIUM: "blue",
  HIGH: "warning",
  URGENT: "error",
};

export function TicketsTable() {
  const [rows, setRows] = useState<TicketRow[] | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState("");

  function load() {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (status) params.set("status", status);
    if (category) params.set("category", category);
    if (priority) params.set("priority", priority);
    api.get<TicketRow[]>(`/api/admin/tickets?${params.toString()}`).then(setRows).catch(() => setRows([]));
  }

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status, category, priority]);

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search ticket ID, business name or email…"
            className="w-full rounded-lg border border-border bg-bg py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-soft"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink">
          <option value="">All statuses</option>
          {Object.entries(TICKET_STATUS_LABELS).map(([k, l]) => (
            <option key={k} value={k}>{l}</option>
          ))}
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink">
          <option value="">All categories</option>
          {Object.entries(TICKET_CATEGORY_LABELS).map(([k, l]) => (
            <option key={k} value={k}>{l}</option>
          ))}
        </select>
        <select value={priority} onChange={(e) => setPriority(e.target.value)} className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink">
          <option value="">All priorities</option>
          {Object.entries(TICKET_PRIORITY_LABELS).map(([k, l]) => (
            <option key={k} value={k}>{l}</option>
          ))}
        </select>
      </div>

      {!rows ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-ink-soft" />
        </div>
      ) : rows.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-ink-soft">No tickets match these filters.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <th className="px-4 py-3">Ticket</th>
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Assigned</th>
                <th className="px-4 py-3">Updated</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} className="border-b border-border last:border-0 hover:bg-bg">
                  <td className="px-4 py-3">
                    <Link href={`/admin/tickets/${t.id}`} className="font-medium text-blue hover:underline">
                      {t.ticketNumber}
                    </Link>
                    <p className="max-w-xs truncate text-xs text-ink-soft">{t.subject}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-ink">{t.organizationName}</p>
                    <p className="text-xs text-ink-soft">{t.createdByEmail}</p>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{TICKET_CATEGORY_LABELS[t.category]}</td>
                  <td className="px-4 py-3">
                    <Badge tone={PRIORITY_TONE[t.priority] ?? "neutral"}>{TICKET_PRIORITY_LABELS[t.priority]}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={STATUS_TONE[t.status] ?? "neutral"}>{TICKET_STATUS_LABELS[t.status]}</Badge>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{t.assignedToName ?? "Unassigned"}</td>
                  <td className="px-4 py-3 text-ink-soft">
                    {new Date(t.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
