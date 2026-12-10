"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { api } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";

type Session = {
  id: string; organizationId: string; organizationName: string; adminUserId: string; adminName: string;
  reason: string; startedAt: string; expiresAt: string; endedAt: string | null; active: boolean;
};

export default function SupportSessionsPage() {
  const session = useSession();
  const isSuperAdmin = session.platformAdminRole === "SUPER_ADMIN";
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [ending, setEnding] = useState<string | null>(null);

  async function load() {
    const d = await api.get<{ sessions: Session[] }>("/api/admin/support-sessions");
    setSessions(d.sessions);
  }

  useEffect(() => {
    void load();
  }, []);

  async function endNow(sessionId: string) {
    setEnding(sessionId);
    try {
      await api.post("/api/admin/support-sessions/end", { sessionId });
      await load();
    } finally {
      setEnding(null);
    }
  }

  if (!sessions) return <Loader2 className="mx-auto mt-20 h-6 w-6 animate-spin text-ink-soft" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy">Support Sessions</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Every time-limited "act as this organization" session, active and past.
        </p>
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Admin</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Started</th>
                <th className="px-4 py-3">Status</th>
                {isSuperAdmin && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`/admin/businesses/${s.organizationId}`} className="font-medium text-blue hover:underline">
                      {s.organizationName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{s.adminName}</td>
                  <td className="px-4 py-3 text-ink-soft">{s.reason}</td>
                  <td className="px-4 py-3 text-ink-soft">{new Date(s.startedAt).toLocaleString("en-IN")}</td>
                  <td className="px-4 py-3">
                    <Badge tone={s.active ? "warning" : "neutral"}>{s.active ? "Active" : "Ended"}</Badge>
                  </td>
                  {isSuperAdmin && (
                    <td className="px-4 py-3 text-right">
                      {s.active && (
                        <Button size="sm" variant="outline" disabled={ending === s.id} onClick={() => void endNow(s.id)}>
                          {ending === s.id ? "Ending…" : "End now"}
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {sessions.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-ink-soft">No support sessions yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
