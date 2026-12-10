"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Loader2, ShieldAlert, ShieldCheck, Clock, LifeBuoy, StickyNote } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { api } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";
import { OrgPlanEditor } from "@/components/platform/OrgPlanEditor";
import { FEATURE_CATALOG, FEATURE_KEYS, planDisplayName, type FeatureKey, type PlanKey } from "@/lib/plans";

type Detail = {
  organization: {
    id: string; name: string; phone: string | null; source: string;
    status: "ACTIVE" | "SUSPENDED"; suspendedAt: string | null; suspendedReason: string | null; createdAt: string;
  };
  owner: { name: string; email: string; lastLoginAt: string | null } | null;
  team: { id: string; name: string; email: string; role: string; active: boolean; lastLoginAt: string | null }[];
  subscription: {
    planKey: PlanKey; status: string;
    limits: { customerLimit: number; invoiceLimit: number; aiAccess: string; aiMonthlyAllowance: number };
    usage: { customers: number; activeInvoices: number; aiThisMonth: number };
    activeOverride: {
      grantedPlanEquivalent: PlanKey | null; featureKeys: FeatureKey[];
      additionalCustomerLimit: number | null; additionalInvoiceLimit: number | null;
      additionalAiMonthlyAllowance: number | null; reason: string; expiresAt: string;
    } | null;
  };
  activeEntitlement: { customCustomerLimit?: number } | null;
  counts: { customers: number; invoices: number };
  supportSessions: { id: string; adminName: string; reason: string; startedAt: string; expiresAt: string; endedAt: string | null }[];
  activityLog: { kind: "admin_action" | "org_action"; actor: string | null; action: string; detail: string | null; createdAt: string }[];
};

export function OrgManagementPanel({ organizationId }: { organizationId: string }) {
  const session = useSession();
  const isSuperAdmin = session.platformAdminRole === "SUPER_ADMIN";
  const [data, setData] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState("");
  const [grantOpen, setGrantOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [noteText, setNoteText] = useState("");

  const load = useCallback(async () => {
    const d = await api.get<Detail>(`/api/admin/businesses/${organizationId}`);
    setData(d);
    setLoading(false);
  }, [organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading || !data) return <Loader2 className="mx-auto mt-20 h-6 w-6 animate-spin text-ink-soft" />;

  async function suspend() {
    setBusy(true);
    setError(null);
    try {
      await api.post(`/api/admin/businesses/${organizationId}/suspend`, { reason: suspendReason });
      setSuspendOpen(false);
      setSuspendReason("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to suspend.");
    } finally {
      setBusy(false);
    }
  }

  async function reactivate() {
    setBusy(true);
    try {
      await api.post(`/api/admin/businesses/${organizationId}/reactivate`, {});
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function addNote() {
    if (!noteText.trim()) return;
    setBusy(true);
    try {
      await api.post(`/api/admin/businesses/${organizationId}/notes`, { note: noteText });
      setNoteText("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  const { organization: org, owner, subscription: sub } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-navy">{org.name}</h1>
            <Badge tone={org.status === "SUSPENDED" ? "error" : "success"}>
              {org.status === "SUSPENDED" ? "Suspended" : "Active"}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-ink-soft">{org.id}</p>
          {owner && (
            <p className="mt-1 text-sm text-ink-soft">
              {owner.name} · {owner.email} · last login{" "}
              {owner.lastLoginAt ? new Date(owner.lastLoginAt).toLocaleDateString("en-IN") : "never"}
            </p>
          )}
          {org.status === "SUSPENDED" && org.suspendedReason && (
            <p className="mt-1 text-xs text-error">Suspended: {org.suspendedReason}</p>
          )}
        </div>
        {isSuperAdmin && (
          <div className="flex gap-2">
            {org.status === "SUSPENDED" ? (
              <Button variant="outline" size="sm" onClick={() => void reactivate()} disabled={busy}>
                <ShieldCheck className="h-4 w-4" /> Reactivate
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => setSuspendOpen(true)}>
                <ShieldAlert className="h-4 w-4" /> Suspend
              </Button>
            )}
            <Button variant="teal" size="sm" onClick={() => setGrantOpen(true)}>
              <Clock className="h-4 w-4" /> Grant Access
            </Button>
          </div>
        )}
        <Button variant="navy" size="sm" onClick={() => setSupportOpen(true)}>
          <LifeBuoy className="h-4 w-4" /> Start support session
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex items-center justify-between">
            <h2 className="font-semibold text-ink">Subscription</h2>
            {isSuperAdmin && (
              <OrgPlanEditor
                organizationId={organizationId}
                initialPlan={sub.planKey}
                initialCustomerLimit={data.activeEntitlement?.customCustomerLimit ?? null}
                initialInvoiceLimit={null}
                initialAiAllowance={null}
              />
            )}
          </CardHeader>
          <CardBody className="space-y-3 text-sm">
            <Row label="Purchased plan" value={planDisplayName(sub.planKey)} />
            <Row label="Customers" value={`${sub.usage.customers} / ${sub.limits.customerLimit}`} />
            <Row label="Active invoices" value={`${sub.usage.activeInvoices} / ${sub.limits.invoiceLimit}`} />
            <Row label="AI this month" value={`${sub.usage.aiThisMonth} / ${sub.limits.aiMonthlyAllowance} (${sub.limits.aiAccess})`} />
            {sub.activeOverride ? (
              <div className="mt-2 space-y-1 rounded-lg border border-teal/30 bg-teal/5 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-teal">Additional access (temporary)</p>
                {sub.activeOverride.grantedPlanEquivalent && (
                  <p className="text-ink">Equivalent to: {planDisplayName(sub.activeOverride.grantedPlanEquivalent)}</p>
                )}
                {sub.activeOverride.featureKeys.length > 0 && (
                  <p className="text-ink-soft">
                    Features: {sub.activeOverride.featureKeys.map((k) => FEATURE_CATALOG[k].label).join(", ")}
                  </p>
                )}
                <p className="text-ink-soft">Reason: {sub.activeOverride.reason}</p>
                <p className="text-ink-soft">Expires: {new Date(sub.activeOverride.expiresAt).toLocaleString("en-IN")}</p>
                {isSuperAdmin && (
                  <button
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await api.delete(`/api/admin/businesses/${organizationId}/entitlement`);
                        await load();
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="mt-1 text-xs font-semibold text-error hover:underline"
                  >
                    Revoke now
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-ink-soft">No temporary access grant active.</p>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader><h2 className="font-semibold text-ink">Team ({data.team.length})</h2></CardHeader>
          <CardBody className="space-y-2 text-sm">
            {data.team.map((t) => (
              <div key={t.id} className="flex items-center justify-between border-b border-border pb-2 last:border-0">
                <div>
                  <p className="font-medium text-ink">{t.name}</p>
                  <p className="text-xs text-ink-soft">{t.email} · {t.role}</p>
                </div>
                <span className="text-xs text-ink-soft">
                  {t.lastLoginAt ? new Date(t.lastLoginAt).toLocaleDateString("en-IN") : "never logged in"}
                </span>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Activity &amp; notes</h2></CardHeader>
        <CardBody className="space-y-4">
          <div className="flex gap-2">
            <input
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Add an internal note…"
              className="flex-1 rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-blue"
            />
            <Button size="sm" onClick={() => void addNote()} disabled={busy || !noteText.trim()}>
              <StickyNote className="h-4 w-4" /> Add note
            </Button>
          </div>
          <div className="max-h-96 space-y-2 overflow-y-auto text-sm">
            {data.activityLog.map((a, i) => (
              <div key={i} className="flex items-start gap-2 border-b border-border pb-2 last:border-0">
                <span className="mt-0.5 rounded-full bg-bg px-2 py-0.5 text-[10px] font-semibold uppercase text-ink-soft">
                  {a.action}
                </span>
                <div className="flex-1">
                  {a.detail && <p className="text-ink">{a.detail}</p>}
                  <p className="text-xs text-ink-soft">
                    {a.actor ?? "System"} · {new Date(a.createdAt).toLocaleString("en-IN")}
                  </p>
                </div>
              </div>
            ))}
            {data.activityLog.length === 0 && <p className="text-ink-soft">No activity recorded yet.</p>}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Support sessions</h2></CardHeader>
        <CardBody className="space-y-2 text-sm">
          {data.supportSessions.map((s) => (
            <div key={s.id} className="flex items-center justify-between border-b border-border pb-2 last:border-0">
              <div>
                <p className="text-ink">{s.adminName} — {s.reason}</p>
                <p className="text-xs text-ink-soft">
                  {new Date(s.startedAt).toLocaleString("en-IN")}
                  {s.endedAt ? ` → ended ${new Date(s.endedAt).toLocaleString("en-IN")}` : " → active"}
                </p>
              </div>
            </div>
          ))}
          {data.supportSessions.length === 0 && <p className="text-ink-soft">No support sessions yet.</p>}
        </CardBody>
      </Card>

      {error && <p className="text-sm text-error">{error}</p>}

      <Modal open={suspendOpen} onClose={() => setSuspendOpen(false)} title="Suspend account">
        <div className="space-y-3 p-5">
          <p className="text-sm text-ink-soft">
            This blocks {org.name} from using DuesPilot until reactivated. Nothing is deleted.
          </p>
          <textarea
            value={suspendReason}
            onChange={(e) => setSuspendReason(e.target.value)}
            placeholder="Reason (required)"
            rows={3}
            className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-blue"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setSuspendOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={() => void suspend()} disabled={busy || !suspendReason.trim()}>
              {busy ? "Suspending…" : "Suspend account"}
            </Button>
          </div>
        </div>
      </Modal>

      <GrantAccessModal
        open={grantOpen}
        onClose={() => setGrantOpen(false)}
        organizationId={organizationId}
        onDone={load}
      />

      <SupportSessionModal
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        organizationId={organizationId}
        onDone={load}
      />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-ink-soft">{label}</span>
      <span className="font-medium text-ink">{value}</span>
    </div>
  );
}

function GrantAccessModal({
  open, onClose, organizationId, onDone,
}: { open: boolean; onClose: () => void; organizationId: string; onDone: () => Promise<void> }) {
  const [grantedPlanEquivalent, setGrantedPlanEquivalent] = useState<PlanKey | "">("");
  const [features, setFeatures] = useState<Set<FeatureKey>>(new Set());
  const [additionalCustomerLimit, setAdditionalCustomerLimit] = useState("");
  const [additionalInvoiceLimit, setAdditionalInvoiceLimit] = useState("");
  const [additionalAiMonthlyAllowance, setAdditionalAiMonthlyAllowance] = useState("");
  const [durationDays, setDurationDays] = useState(15);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleFeature(key: FeatureKey) {
    setFeatures((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      await api.post(`/api/admin/businesses/${organizationId}/entitlement`, {
        grantedPlanEquivalent: grantedPlanEquivalent || null,
        featureKeys: Array.from(features),
        additionalCustomerLimit: additionalCustomerLimit ? Number(additionalCustomerLimit) : null,
        additionalInvoiceLimit: additionalInvoiceLimit ? Number(additionalInvoiceLimit) : null,
        additionalAiMonthlyAllowance: additionalAiMonthlyAllowance ? Number(additionalAiMonthlyAllowance) : null,
        durationDays,
        reason,
      });
      onClose();
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to grant access.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Grant temporary access">
      <div className="space-y-4 p-5">
        <p className="text-xs text-ink-soft">
          Always additional to the purchased plan and billing — never creates a payment or changes what the
          customer is actually subscribed to.
        </p>
        <div>
          <label className="text-xs font-semibold text-ink-soft">Plan-equivalent bundle (optional)</label>
          <select
            value={grantedPlanEquivalent}
            onChange={(e) => setGrantedPlanEquivalent(e.target.value as PlanKey | "")}
            className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
          >
            <option value="">None — pick specific features/limits below</option>
            <option value="STARTER">Starter-level</option>
            <option value="GROWTH">Growth-level</option>
          </select>
        </div>
        <div>
          <label className="text-xs font-semibold text-ink-soft">Individual features</label>
          <div className="mt-1 space-y-1.5">
            {FEATURE_KEYS.map((key) => (
              <label key={key} className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={features.has(key)} onChange={() => toggleFeature(key)} />
                {FEATURE_CATALOG[key].label}
                {!FEATURE_CATALOG[key].enforced && (
                  <span className="text-[10px] text-ink-soft">(not yet enforced in product)</span>
                )}
              </label>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className="text-xs">
            + Customers
            <input type="number" value={additionalCustomerLimit} onChange={(e) => setAdditionalCustomerLimit(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-2 py-1.5 text-sm" />
          </label>
          <label className="text-xs">
            + Invoices
            <input type="number" value={additionalInvoiceLimit} onChange={(e) => setAdditionalInvoiceLimit(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-2 py-1.5 text-sm" />
          </label>
          <label className="text-xs">
            + AI/month
            <input type="number" value={additionalAiMonthlyAllowance} onChange={(e) => setAdditionalAiMonthlyAllowance(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-2 py-1.5 text-sm" />
          </label>
        </div>
        <div>
          <label className="text-xs font-semibold text-ink-soft">Duration</label>
          <div className="mt-1 flex gap-2">
            {[7, 15, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDurationDays(d)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${durationDays === d ? "border-blue bg-blue/10 text-blue" : "border-border text-ink-soft"}`}
              >
                {d} days
              </button>
            ))}
            <input
              type="number"
              value={durationDays}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              className="w-20 rounded-lg border border-border px-2 py-1.5 text-xs"
            />
          </div>
        </div>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Reason (required)"
          rows={2}
          className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-blue"
        />
        {error && <p className="text-xs text-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" onClick={() => void submit()} disabled={saving || !reason.trim()}>
            {saving ? "Granting…" : "Grant access"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function SupportSessionModal({
  open, onClose, organizationId, onDone,
}: { open: boolean; onClose: () => void; organizationId: string; onDone: () => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      await api.post("/api/admin/support-sessions", { organizationId, reason, durationMinutes });
      setStarted(true);
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start support session.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={() => { onClose(); setStarted(false); }} title="Start support session">
      <div className="space-y-4 p-5">
        {started ? (
          <div className="space-y-3 text-sm">
            <p className="text-ink">
              Support session started. You can now open this organization&rsquo;s dashboard — a banner will show
              you&rsquo;re in support mode the whole time, and you can end it from there or here.
            </p>
            <Link href="/dashboard" className="font-semibold text-blue hover:underline">
              Open their dashboard →
            </Link>
          </div>
        ) : (
          <>
            <p className="text-xs text-ink-soft">
              Never uses or requests the customer&rsquo;s password. Time-limited, logged, and visible to you on
              every page via a banner while active.
            </p>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for access (required)"
              rows={2}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-blue"
            />
            <div>
              <label className="text-xs font-semibold text-ink-soft">Duration (minutes, max 60)</label>
              <input
                type="number"
                min={5}
                max={60}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="mt-1 w-24 rounded-lg border border-border px-2 py-1.5 text-sm"
              />
            </div>
            {error && <p className="text-xs text-error">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
              <Button size="sm" onClick={() => void submit()} disabled={saving || !reason.trim()}>
                {saving ? "Starting…" : "Start session"}
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
