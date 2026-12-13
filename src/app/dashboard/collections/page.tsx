"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Phone, Mail, AlertTriangle, Sparkles } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { formatINR } from "@/lib/utils";
import { RiskScorePopover } from "@/components/dashboard/RiskScoreExplain";
import { api, ApiError, type WorklistRow, type RiskTier, type ReminderSettings } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";

const RISK_TONE: Record<RiskTier, "success" | "warning" | "error"> = {
  LOW: "success",
  MEDIUM: "warning",
  HIGH: "error",
};
const CAN_WRITE_ROLES = ["OWNER", "ADMIN", "FINANCE_MANAGER", "ACCOUNTS_EXECUTIVE"];
const TIER_FILTERS = ["All", "HIGH", "MEDIUM", "LOW"] as const;

export default function CollectionsWorklistPage() {
  const session = useSession();
  const canWrite = CAN_WRITE_ROLES.includes(session.role);
  const [rows, setRows] = useState<WorklistRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tier, setTier] = useState<(typeof TIER_FILTERS)[number]>("All");
  const [sendingFor, setSendingFor] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, string>>({});
  const [remindersEnabled, setRemindersEnabled] = useState<boolean | null>(null);
  const [planLocked, setPlanLocked] = useState<string | null>(null);
  const [aiBriefs, setAiBriefs] = useState<Record<string, string>>({});
  const [aiLoadingFor, setAiLoadingFor] = useState<string | null>(null);

  function load() {
    setLoading(true);
    api
      .get<WorklistRow[]>("/api/collections/worklist")
      .then(setRows)
      .catch((err) => {
        if (err instanceof ApiError && err.body?.code === "FEATURE_NOT_AVAILABLE") {
          setPlanLocked(err.message);
        }
      })
      .finally(() => setLoading(false));
    api
      .get<ReminderSettings>("/api/org/reminder-settings")
      .then((s) => setRemindersEnabled(s.remindersEmailEnabled))
      .catch(() => setRemindersEnabled(null));
  }
  useEffect(load, []);

  async function sendNow(customerId: string) {
    setSendingFor(customerId);
    try {
      const res = await api.post<{ ok: boolean; invoiceNumber?: string; error?: string }>(
        "/api/collections/send-reminder",
        { customerId }
      );
      setResults((r) => ({ ...r, [customerId]: res.ok ? `Sent (${res.invoiceNumber})` : `Failed: ${res.error}` }));
    } catch (err) {
      setResults((r) => ({ ...r, [customerId]: err instanceof ApiError ? `Failed: ${err.message}` : "Failed" }));
    } finally {
      setSendingFor(null);
    }
  }

  async function getAiTake(customerId: string) {
    setAiLoadingFor(customerId);
    try {
      const res = await api.post<{ brief: string }>("/api/collections/worklist/ai-brief", { customerId });
      setAiBriefs((b) => ({ ...b, [customerId]: res.brief }));
    } catch (err) {
      setAiBriefs((b) => ({ ...b, [customerId]: err instanceof ApiError ? err.message : "Could not get an AI take right now." }));
    } finally {
      setAiLoadingFor(null);
    }
  }

  const filtered = tier === "All" ? rows : rows.filter((r) => r.riskTier === tier);
  const atRiskCount = rows.filter((r) => r.creditExposure !== "NONE").length;

  if (!loading && planLocked) {
    return (
      <Card className="p-8 text-center">
        <h3 className="font-semibold text-ink">Collections worklist is a Growth-plan feature</h3>
        <p className="mt-1 text-sm text-ink-soft">{planLocked}</p>
        <Button href="/dashboard/billing" size="sm" className="mt-4">Upgrade Plan</Button>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <p className="text-sm text-ink-soft">
          Every customer with money outstanding, ranked by a rule-based risk score (not AI — see each row&rsquo;s
          breakdown) so the riskiest accounts surface first, not just the oldest invoice.
        </p>
        {atRiskCount > 0 && (
          <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-warning">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {atRiskCount} customer{atRiskCount > 1 ? "s are" : " is"} at or approaching their credit limit —
              review terms before extending more credit.
            </span>
          </div>
        )}
        {remindersEnabled === false && (
          <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-warning">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Email reminders are turned off for this organization, so &ldquo;Send reminder now&rdquo; won&rsquo;t send
              anything right now either. Turn them on in{" "}
              <Link href="/dashboard/reminders" className="font-medium underline">Dashboard &rarr; Reminders</Link>{" "}
              once you have real customer data.
            </span>
          </div>
        )}
      </Card>

      <Card className="flex flex-wrap items-center gap-2 p-4">
        <span className="text-sm font-medium text-ink-soft">Risk:</span>
        {TIER_FILTERS.map((t) => (
          <button
            key={t}
            onClick={() => setTier(t)}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              tier === t ? "bg-navy text-white" : "bg-bg text-ink-soft hover:bg-border/50"
            }`}
          >
            {t}
          </button>
        ))}
      </Card>

      {loading && <Loader2 className="mx-auto h-6 w-6 animate-spin text-ink-soft" />}

      <div className="grid gap-3">
        {!loading && filtered.map((w) => (
          <Card key={w.customerId}>
            <CardBody className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Link href={`/dashboard/customers/${w.customerId}`} className="font-medium text-blue hover:underline">
                    {w.businessName}
                  </Link>
                  <span className="inline-flex items-center gap-1">
                    <Badge tone={RISK_TONE[w.riskTier]}>{w.riskTier} &middot; {w.riskScore}</Badge>
                    <RiskScorePopover score={w.riskScore} tier={w.riskTier} factors={w.factors} customerName={w.businessName} />
                  </span>
                  {w.creditExposure === "OVER" && <Badge tone="error">Over credit limit</Badge>}
                  {w.creditExposure === "APPROACHING" && <Badge tone="warning">Approaching credit limit</Badge>}
                </div>
                <p className="mt-0.5 text-xs text-ink-soft">{w.contactPerson}</p>
                <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-ink-soft">
                  {w.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" /> {w.email}</span>}
                  <span className="flex items-center gap-1"><Phone className="h-3 w-3" /> {w.phone}</span>
                </div>
                <p className="mt-2 max-w-md text-sm text-ink">{w.recommendedAction}</p>
                {aiBriefs[w.customerId] ? (
                  <p className="mt-1.5 flex items-start gap-1.5 max-w-md text-sm text-blue">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {aiBriefs[w.customerId]}
                  </p>
                ) : (
                  <button
                    onClick={() => getAiTake(w.customerId)}
                    disabled={aiLoadingFor === w.customerId}
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-blue hover:underline disabled:opacity-50"
                  >
                    {aiLoadingFor === w.customerId ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="h-3 w-3" />
                    )}
                    Get AI take
                  </button>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs text-ink-soft">Outstanding</p>
                <p className="text-lg font-bold text-ink">{formatINR(w.totalOutstanding)}</p>
                {canWrite && w.email && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    onClick={() => sendNow(w.customerId)}
                    disabled={sendingFor === w.customerId || remindersEnabled === false}
                    title={remindersEnabled === false ? "Reminders are turned off for this organization" : undefined}
                  >
                    {sendingFor === w.customerId ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send reminder now"}
                  </Button>
                )}
                {results[w.customerId] && <p className="mt-1 text-xs text-ink-soft">{results[w.customerId]}</p>}
              </div>
            </CardBody>
          </Card>
        ))}
        {!loading && filtered.length === 0 && (
          <Card className="p-10 text-center text-sm text-ink-soft">
            {rows.length === 0 ? "Nothing outstanding right now." : "No customers at this risk level."}
          </Card>
        )}
      </div>
    </div>
  );
}
