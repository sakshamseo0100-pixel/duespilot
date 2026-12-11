"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, Plus } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { formatDate } from "@/lib/utils";
import { api, ApiError, type FollowUpRow, type CustomerRow, type InvoiceRow } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";
import { FeatureTip } from "@/components/dashboard/onboarding/FeatureTip";

const PRIORITIES = ["All", "High", "Medium", "Low"] as const;
const STATUS_OPTIONS = [
  "PENDING", "SCHEDULED", "CONTACTED", "PROMISE_TO_PAY", "AWAITING_PAYMENT",
  "DISPUTED", "RESOLVED", "ESCALATED",
];
const CAN_WRITE_ROLES = ["OWNER", "ADMIN", "FINANCE_MANAGER", "ACCOUNTS_EXECUTIVE"];

export default function FollowUpsPage() {
  const session = useSession();
  const canWrite = CAN_WRITE_ROLES.includes(session.role);
  const [rows, setRows] = useState<FollowUpRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>("All");
  const [addOpen, setAddOpen] = useState(false);

  function load() {
    setLoading(true);
    api.get<FollowUpRow[]>("/api/followups").then(setRows).finally(() => setLoading(false));
  }
  useEffect(() => {
    api.get<FollowUpRow[]>("/api/followups").then((rows) => { setRows(rows); setLoading(false); });
  }, []);

  async function setStatus(id: string, status: string) {
    setRows((prev) => prev.map((f) => (f.id === id ? { ...f, status } : f)));
    try {
      await api.patch(`/api/followups/${id}`, { status });
    } catch {
      load(); // revert to server truth on failure
    }
  }

  const filtered = useMemo(() => {
    let list = rows;
    if (priority !== "All") list = list.filter((f) => f.priority === priority);
    const order: Record<string, number> = { High: 0, Medium: 1, Low: 2 };
    return [...list].sort((a, b) => (order[a.priority] ?? 1) - (order[b.priority] ?? 1));
  }, [rows, priority]);

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-2 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-ink-soft">Priority:</span>
          {PRIORITIES.map((p) => (
            <button
              key={p}
              onClick={() => setPriority(p)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                priority === p ? "bg-navy text-white" : "bg-bg text-ink-soft hover:bg-border/50"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        {canWrite && (
          <FeatureTip tip="set_followup" message="Schedule the next action for an outstanding customer.">
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" /> New Follow-up
            </Button>
          </FeatureTip>
        )}
      </Card>

      {loading && <Loader2 className="mx-auto h-6 w-6 animate-spin text-ink-soft" />}

      <div className="grid gap-4">
        {!loading && filtered.map((f) => (
          <Card key={f.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/dashboard/customers/${f.customerId}`} className="font-medium text-blue hover:underline">
                  {f.customerName}
                </Link>
                <Badge tone={f.priority === "High" ? "error" : f.priority === "Medium" ? "warning" : "neutral"}>
                  {f.priority} priority
                </Badge>
                <Badge tone="blue">{f.channel.replace(/_/g, " ")}</Badge>
                {f.assignedToName && <Badge tone="neutral">Assigned: {f.assignedToName}</Badge>}
              </div>
              <p className="mt-1 text-sm text-ink-soft">
                {f.invoiceNumber ?? "—"} &middot; Next action: {f.nextAction ?? "—"}
              </p>
              <p className="mt-0.5 text-xs text-ink-soft">
                Last contact {f.lastContactAt ? formatDate(f.lastContactAt) : "never"}
                {f.promiseToPayDate && <> &middot; Promise to pay {formatDate(f.promiseToPayDate)}</>}
              </p>
            </div>
            <select
              value={f.status}
              disabled={!canWrite}
              onChange={(e) => setStatus(f.id, e.target.value)}
              className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20 disabled:opacity-70"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
              ))}
            </select>
          </Card>
        ))}
        {!loading && filtered.length === 0 && (
          <Card className="p-8 text-center text-sm text-ink-soft">No follow-ups match this priority.</Card>
        )}
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-2 p-4 text-xs text-ink-soft">
        <span>
          Status and scheduling are tracked here, but no messages are actually sent — see Settings for
          what&apos;s required to connect email and WhatsApp Business so reminders go out for real.
        </span>
        <Button variant="outline" size="sm" disabled>
          Send scheduled reminders
        </Button>
      </Card>

      <AddFollowUpModal open={addOpen} onClose={() => setAddOpen(false)} onDone={load} />
    </div>
  );
}

function AddFollowUpModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [invoiceId, setInvoiceId] = useState("");
  const [channel, setChannel] = useState("EMAIL");
  const [priority, setPriority] = useState("Medium");
  const [nextAction, setNextAction] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) api.get<CustomerRow[]>("/api/customers").then((c) => { setCustomers(c); if (c[0]) setCustomerId(c[0].id); });
  }, [open]);

  useEffect(() => {
    if (customerId) api.get<InvoiceRow[]>(`/api/invoices?customerId=${customerId}`).then((rows) => setInvoices(rows.filter((r) => r.outstanding > 0)));
  }, [customerId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.post("/api/followups", { customerId, invoiceId: invoiceId || undefined, channel, priority, nextAction: nextAction || undefined });
      setNextAction("");
      onClose();
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create follow-up.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="New Follow-up">
      {customers.length === 0 ? (
        <div className="space-y-4 text-sm">
          <p className="text-ink-soft">
            You haven&apos;t added any customers yet, so there&apos;s no one to follow up with.
            Add a customer first, then come back here.
          </p>
          <Button href="/dashboard/customers" className="w-full">
            Go to Customers
          </Button>
        </div>
      ) : (
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-sm">
          <span className="font-medium text-ink">Customer</span>
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20">
            {customers.map((c) => <option key={c.id} value={c.id}>{c.businessName}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">Related invoice (optional)</span>
          <select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20">
            <option value="">— None —</option>
            {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNumber}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium text-ink">Channel</span>
            <select value={channel} onChange={(e) => setChannel(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20">
              {["EMAIL", "WHATSAPP", "PHONE_CALL", "SMS"].map((c) => <option key={c} value={c}>{c.replace("_", " ")}</option>)}
            </select>
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Priority</span>
            <select value={priority} onChange={(e) => setPriority(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20">
              {["High", "Medium", "Low"].map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
        </div>
        <label className="block text-sm">
          <span className="font-medium text-ink">Next action</span>
          <input value={nextAction} onChange={(e) => setNextAction(e.target.value)} placeholder="e.g. Call to confirm payment date"
            className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20" />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create Follow-up"}
        </Button>
      </form>
      )}
    </Modal>
  );
}
