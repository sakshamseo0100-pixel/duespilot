"use client";

import { Fragment, useEffect, useState } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import { api } from "@/lib/api-client";

type Lead = {
  id: string;
  fullName: string;
  businessName: string;
  businessEmail: string;
  phone: string;
  industry: string;
  city: string;
  // No longer asked on the public form — null on leads submitted since the
  // form was trimmed; older leads still have their original answers.
  monthlyInvoiceVolume: string | null;
  estimatedOutstanding: string | null;
  currentAccountingSoftware: string | null;
  mainChallenge: string | null;
  preferredContactMethod: string | null;
  message: string | null;
  status: "NEW" | "CONTACTED" | "CONVERTED" | "DISMISSED";
  createdAt: string;
};

const STATUS_STYLE: Record<Lead["status"], string> = {
  NEW: "bg-blue/10 text-blue",
  CONTACTED: "bg-amber-100 text-amber-700",
  CONVERTED: "bg-teal/10 text-teal",
  DISMISSED: "bg-bg text-ink-soft",
};

export function LeadsTable() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  function load() {
    api
      .get<{ leads: Lead[] }>("/api/platform/leads")
      .then((d) => setLeads(d.leads))
      .catch(() => setLeads([]))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  async function updateStatus(id: string, status: Lead["status"]) {
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
    try {
      await api.patch(`/api/platform/leads`, { id, status });
    } catch {
      load(); // revert to server truth on failure
    }
  }

  const newCount = leads.filter((l) => l.status === "NEW").length;

  return (
    <Card>
      <CardHeader>
        <h2 className="font-semibold text-ink">
          Demo requests / leads {newCount > 0 && <span className="ml-2 rounded-full bg-blue/10 px-2 py-0.5 text-xs font-semibold text-blue">{newCount} new</span>}
        </h2>
      </CardHeader>
      {loading ? (
        <p className="px-4 py-6 text-sm text-ink-soft">Loading…</p>
      ) : leads.length === 0 ? (
        <p className="px-4 py-6 text-sm text-ink-soft">No demo requests yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">City</th>
                <th className="px-4 py-3">Received</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <Fragment key={l.id}>
                  <tr
                    key={l.id}
                    className="cursor-pointer border-b border-border last:border-0 hover:bg-bg"
                    onClick={() => setExpanded(expanded === l.id ? null : l.id)}
                  >
                    <td className="px-4 py-3 font-medium text-ink">{l.businessName}</td>
                    <td className="px-4 py-3 text-ink-soft">
                      {l.fullName}
                      <div className="text-xs">{l.businessEmail} · {l.phone}</div>
                    </td>
                    <td className="px-4 py-3 text-ink-soft">{l.city}</td>
                    <td className="px-4 py-3 text-ink-soft">
                      {new Date(l.createdAt).toLocaleDateString("en-IN", { year: "numeric", month: "short", day: "numeric" })}
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={l.status}
                        onChange={(e) => updateStatus(l.id, e.target.value as Lead["status"])}
                        className={`rounded-full border-0 px-2 py-1 text-xs font-semibold outline-none ${STATUS_STYLE[l.status]}`}
                      >
                        {(["NEW", "CONTACTED", "CONVERTED", "DISMISSED"] as const).map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                  {expanded === l.id && (
                    <tr className="border-b border-border bg-bg last:border-0">
                      <td colSpan={5} className="px-4 py-3 text-xs text-ink-soft">
                        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3">
                          <div><span className="font-semibold text-ink">Industry:</span> {l.industry}</div>
                          {l.monthlyInvoiceVolume && <div><span className="font-semibold text-ink">Monthly invoices:</span> {l.monthlyInvoiceVolume}</div>}
                          {l.estimatedOutstanding && <div><span className="font-semibold text-ink">Outstanding:</span> {l.estimatedOutstanding}</div>}
                          {l.currentAccountingSoftware && <div><span className="font-semibold text-ink">Current software:</span> {l.currentAccountingSoftware}</div>}
                          {l.preferredContactMethod && <div><span className="font-semibold text-ink">Prefers:</span> {l.preferredContactMethod}</div>}
                          {l.mainChallenge && <div><span className="font-semibold text-ink">Main challenge:</span> {l.mainChallenge}</div>}
                        </div>
                        {l.message && (
                          <div className="mt-2">
                            <span className="font-semibold text-ink">Message:</span> {l.message}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
