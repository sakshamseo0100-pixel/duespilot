"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { formatDate } from "@/lib/utils";
import { api, ApiError, type DisputeRow, type InvoiceRow } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";

const STATUS_OPTIONS = ["OPEN", "UNDER_REVIEW", "AWAITING_CUSTOMER", "RESOLVED", "REJECTED"];
const CATEGORIES = ["QUANTITY", "QUALITY", "RATE", "BILLING", "DAMAGE", "DELIVERY", "OTHER"];
const toneFor: Record<string, "error" | "warning" | "blue" | "success" | "neutral"> = {
  OPEN: "error",
  UNDER_REVIEW: "warning",
  AWAITING_CUSTOMER: "blue",
  RESOLVED: "success",
  REJECTED: "neutral",
};
const CAN_WRITE_ROLES = ["OWNER", "ADMIN", "FINANCE_MANAGER", "ACCOUNTS_EXECUTIVE"];

export default function DisputesPage() {
  const session = useSession();
  const canWrite = CAN_WRITE_ROLES.includes(session.role);
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [addOpen, setAddOpen] = useState(false);
  const [planLocked, setPlanLocked] = useState<string | null>(null);

  function fetchDisputes() {
    return api
      .get<DisputeRow[]>("/api/disputes")
      .then(setDisputes)
      .catch((err) => {
        if (err instanceof ApiError && err.body?.code === "FEATURE_NOT_AVAILABLE") {
          setPlanLocked(err.message);
        }
      })
      .finally(() => setLoading(false));
  }
  function load() {
    setLoading(true);
    fetchDisputes();
  }
  useEffect(() => {
    fetchDisputes();
  }, []);

  async function setStatus(id: string, status: string) {
    try {
      await api.patch(`/api/disputes/${id}`, { status, resolutionNotes: notesDraft[id] });
      load();
    } catch {
      /* surfaced via reload no-op */
    }
  }

  if (!loading && planLocked) {
    return (
      <Card className="p-8 text-center">
        <h3 className="font-semibold text-ink">Disputes management is a Growth-plan feature</h3>
        <p className="mt-1 text-sm text-ink-soft">{planLocked}</p>
        <Button href="/dashboard/billing" size="sm" className="mt-4">Upgrade Plan</Button>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {canWrite && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> New Dispute</Button>
        </div>
      )}

      {loading && <Loader2 className="mx-auto h-6 w-6 animate-spin text-ink-soft" />}

      {!loading && disputes.map((d) => (
        <Card key={d.id}>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-ink">
                {d.invoiceNumber} &middot; {d.customerName}
              </h3>
              <p className="text-xs text-ink-soft">
                Raised {formatDate(d.createdAt)} &middot; Assigned to {d.assignedToName ?? "Unassigned"}
              </p>
            </div>
            <Badge tone={toneFor[d.status]}>{d.status.replace(/_/g, " ")}</Badge>
          </CardHeader>
          <CardBody className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Badge tone="neutral">{d.category}</Badge>
              {d.nextActionDate && <Badge tone="warning">Next action {formatDate(d.nextActionDate)}</Badge>}
            </div>
            <p className="text-sm text-ink-soft">{d.description}</p>
            {d.resolutionNotes && (
              <p className="rounded-lg bg-bg px-3.5 py-2.5 text-xs text-ink-soft">
                <strong className="text-ink">Resolution notes:</strong> {d.resolutionNotes}
              </p>
            )}
            {canWrite && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <select
                  value={d.status}
                  onChange={(e) => setStatus(d.id, e.target.value)}
                  className="rounded-lg border border-border bg-surface text-ink px-3 py-2 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                >
                  {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
                </select>
                <input
                  placeholder="Add resolution note..."
                  value={notesDraft[d.id] ?? ""}
                  onChange={(e) => setNotesDraft((n) => ({ ...n, [d.id]: e.target.value }))}
                  className="flex-1 rounded-lg border border-border bg-surface text-ink px-3.5 py-2 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                />
              </div>
            )}
          </CardBody>
        </Card>
      ))}
      {!loading && disputes.length === 0 && (
        <Card className="p-8 text-center text-sm text-ink-soft">No disputes logged.</Card>
      )}

      <AddDisputeModal open={addOpen} onClose={() => setAddOpen(false)} onDone={load} />
    </div>
  );
}

function AddDisputeModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [invoiceId, setInvoiceId] = useState("");
  const [category, setCategory] = useState("QUANTITY");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => {
        api.get<InvoiceRow[]>(`/api/invoices${invoiceSearch ? `?search=${encodeURIComponent(invoiceSearch)}` : ""}`).then(setInvoices);
      }, 200);
      return () => clearTimeout(t);
    }
  }, [open, invoiceSearch]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.post("/api/disputes", { invoiceId, category, description });
      setDescription("");
      onClose();
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create dispute.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="New Dispute">
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-sm">
          <span className="font-medium text-ink">Search invoice</span>
          <input value={invoiceSearch} onChange={(e) => setInvoiceSearch(e.target.value)} placeholder="Invoice number or customer"
            className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20" />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">Invoice</span>
          <select required value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20">
            <option value="">Select an invoice...</option>
            {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNumber} — {i.customerName}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">Description</span>
          <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20" />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create Dispute"}
        </Button>
      </form>
    </Modal>
  );
}
