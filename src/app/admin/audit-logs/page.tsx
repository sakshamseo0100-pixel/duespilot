"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { api } from "@/lib/api-client";

type LogRow = {
  id: string; adminName: string; targetOrganizationId: string | null; targetOrganizationName: string | null;
  action: string; detail: string | null; createdAt: string;
};

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<LogRow[] | null>(null);

  useEffect(() => {
    api.get<{ logs: LogRow[] }>("/api/admin/audit-logs").then((d) => setLogs(d.logs));
  }, []);

  if (!logs) return <Loader2 className="mx-auto mt-20 h-6 w-6 animate-spin text-ink-soft" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy">Audit Logs</h1>
        <p className="mt-1 text-sm text-ink-soft">Every Super Admin action — who, what, when, on which business.</p>
      </div>
      <Card>
        <div className="max-h-[70vh] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Admin</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Detail</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-border last:border-0">
                  <td className="whitespace-nowrap px-4 py-3 text-ink-soft">{new Date(l.createdAt).toLocaleString("en-IN")}</td>
                  <td className="px-4 py-3 text-ink">{l.adminName}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-bg px-2 py-0.5 text-xs font-semibold text-ink-soft">{l.action}</span>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">
                    {l.targetOrganizationId ? (
                      <Link href={`/admin/businesses/${l.targetOrganizationId}`} className="text-blue hover:underline">
                        {l.targetOrganizationName}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{l.detail ?? "—"}</td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-ink-soft">No admin actions recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
