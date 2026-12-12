"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatINR, formatDate } from "@/lib/utils";
import { api, ApiError, type CustomerRow, type InvoiceRow, type PaymentRow } from "@/lib/api-client";
import Link from "next/link";
import { Loader2, UploadCloud } from "lucide-react";

export default function ReconciliationPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [openInvoices, setOpenInvoices] = useState<InvoiceRow[]>([]);
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("NEFT");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [tab, setTab] = useState<"recent" | "unallocated">("recent");
  const [allocatingPayment, setAllocatingPayment] = useState<PaymentRow | null>(null);

  useEffect(() => {
    api.get<CustomerRow[]>("/api/customers").then((c) => {
      setCustomers(c);
      if (c[0]) setCustomerId(c[0].id);
    });
  }, []);

  const loadPayments = useCallback(() => {
    api.get<PaymentRow[]>(`/api/payments?${tab === "unallocated" ? "unallocated=1" : ""}`).then(setPayments);
  }, [tab]);

  useEffect(() => { loadPayments(); }, [loadPayments]);

  useEffect(() => {
    if (!customerId) return;
    api.get<InvoiceRow[]>(`/api/invoices?customerId=${customerId}`).then((rows) => {
      setOpenInvoices(rows.filter((r) => r.outstanding > 0.01 && r.status !== "CANCELLED"));
      setAllocations({});
    });
  }, [customerId]);

  const allocatedTotal = Object.values(allocations).reduce((s, v) => s + (Number(v) || 0), 0);
  const unallocatedRemainder = Math.max((Number(amount) || 0) - allocatedTotal, 0);

  function autoAllocate() {
    let remaining = Number(amount) || 0;
    const next: Record<string, string> = {};
    const sorted = [...openInvoices].sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    for (const inv of sorted) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, inv.outstanding);
      if (take > 0) {
        next[inv.id] = String(take);
        remaining -= take;
      }
    }
    setAllocations(next);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      setError("Enter a valid payment amount.");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/api/payments", {
        customerId,
        amount: amt,
        paymentDate,
        method,
        referenceNumber: reference || undefined,
        notes: notes || undefined,
        allocations: Object.entries(allocations)
          .filter(([, v]) => Number(v) > 0)
          .map(([invoiceId, v]) => ({ invoiceId, amount: Number(v) })),
      });
      setAmount("");
      setReference("");
      setNotes("");
      setAllocations({});
      loadPayments();
      // refresh invoice list for this customer
      const rows = await api.get<InvoiceRow[]>(`/api/invoices?customerId=${customerId}`);
      setOpenInvoices(rows.filter((r) => r.outstanding > 0.01 && r.status !== "CANCELLED"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not record payment.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card data-tour="reconciliation-record-payment" className="lg:col-span-2">
        <CardHeader className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-ink">Record a Payment</h2>
          <Link
            href="/dashboard/reconciliation/bank-import"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline"
          >
            <UploadCloud className="h-3.5 w-3.5" /> Import a bank statement
          </Link>
        </CardHeader>
        <CardBody>
          {customers.length === 0 ? (
            <div className="space-y-4 text-sm">
              <p className="text-ink-soft">
                You haven&apos;t added any customers yet, so there&apos;s no one to record a payment against.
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
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.businessName}</option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-4">
              <label className="block text-sm">
                <span className="font-medium text-ink">Amount received</span>
                <input
                  type="number" required min={1} step="0.01"
                  value={amount} onChange={(e) => setAmount(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-ink">Payment date</span>
                <input
                  type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <label className="block text-sm">
                <span className="font-medium text-ink">Method</span>
                <select
                  value={method} onChange={(e) => setMethod(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                >
                  {["NEFT", "RTGS", "IMPS", "UPI", "CHEQUE", "OTHER"].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="font-medium text-ink">UTR / reference</span>
                <input
                  value={reference} onChange={(e) => setReference(e.target.value)}
                  placeholder="UTR / cheque no."
                  className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                />
              </label>
            </div>

            <label className="block text-sm">
              <span className="font-medium text-ink">Notes</span>
              <input
                value={notes} onChange={(e) => setNotes(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
              />
            </label>

            <div className="rounded-lg border border-border p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Allocate to invoices</span>
                <button type="button" onClick={autoAllocate} className="text-xs font-semibold text-blue hover:underline">
                  Auto-allocate (oldest first)
                </button>
              </div>
              <div className="max-h-48 space-y-2 overflow-y-auto">
                {openInvoices.length === 0 && (
                  <p className="text-xs text-ink-soft">No open invoices for this customer.</p>
                )}
                {openInvoices.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-ink-soft">
                      {inv.invoiceNumber} <span className="text-ink-soft/70">({formatINR(inv.outstanding)} due)</span>
                    </span>
                    <input
                      type="number" min={0} step="0.01" max={inv.outstanding}
                      value={allocations[inv.id] ?? ""}
                      onChange={(e) => setAllocations((a) => ({ ...a, [inv.id]: e.target.value }))}
                      className="w-24 rounded-md border border-border bg-surface text-ink px-2 py-1 text-right outline-none focus:border-blue"
                    />
                  </div>
                ))}
              </div>
              {unallocatedRemainder > 0 && (
                <p className="mt-2 text-xs text-warning">
                  {formatINR(unallocatedRemainder)} will be recorded as unallocated — you can allocate it to future invoices later.
                </p>
              )}
            </div>

            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <Button type="submit" className="w-full" disabled={submitting || !customerId}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Record & Reconcile"}
            </Button>
          </form>
          )}
          <p className="mt-4 text-xs text-ink-soft">
            Payments are matched manually against selected invoices. DuesPilot does not automatically
            access or match live bank transactions — see Settings for bank-feed integration status.
          </p>
        </CardBody>
      </Card>

      <Card data-tour="reconciliation-payment-history" className="lg:col-span-3">
        <CardHeader className="flex items-center justify-between">
          <h2 className="font-semibold text-ink">Payment History</h2>
          <div className="flex gap-1 rounded-lg bg-bg p-1 text-xs font-medium">
            <button
              onClick={() => setTab("recent")}
              className={`rounded-md px-3 py-1.5 ${tab === "recent" ? "bg-surface shadow-sm text-ink" : "text-ink-soft"}`}
            >
              All Payments
            </button>
            <button
              onClick={() => setTab("unallocated")}
              className={`rounded-md px-3 py-1.5 ${tab === "unallocated" ? "bg-surface shadow-sm text-ink" : "text-ink-soft"}`}
            >
              Unallocated
            </button>
          </div>
        </CardHeader>
        <CardBody className="max-h-[560px] space-y-3 overflow-y-auto scrollbar-thin">
          {payments.length === 0 && <p className="text-sm text-ink-soft">No payments to show.</p>}
          {payments.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">
                  {p.customerName} {p.referenceNumber ? `· ${p.referenceNumber}` : ""}
                </p>
                <p className="text-xs text-ink-soft">
                  {p.method} &middot; {formatDate(p.paymentDate)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-success">{formatINR(p.amount)}</span>
                {p.unallocated > 0.01 ? (
                  <button onClick={() => setAllocatingPayment(p)}>
                    <Badge tone="warning">Allocate {formatINR(p.unallocated)}</Badge>
                  </button>
                ) : (
                  <Badge tone="success">Fully allocated</Badge>
                )}
              </div>
            </div>
          ))}
        </CardBody>
      </Card>

      <AllocatePaymentModal
        payment={allocatingPayment}
        onClose={() => setAllocatingPayment(null)}
        onDone={() => { setAllocatingPayment(null); loadPayments(); }}
      />
    </div>
  );
}

function AllocatePaymentModal({
  payment,
  onClose,
  onDone,
}: {
  payment: PaymentRow | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!payment) return;
    api.get<InvoiceRow[]>(`/api/invoices?customerId=${payment.customerId}`).then((rows) => {
      setInvoices(rows.filter((r) => r.outstanding > 0.01 && r.status !== "CANCELLED"));
      setAllocations({});
    });
  }, [payment]);

  if (!payment) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!payment) return;
    setSubmitting(true);
    setError(null);
    try {
      // This records a NEW zero-amount-adjacent payment path isn't ideal;
      // instead we re-use the payments POST endpoint is designed for new
      // payments. Allocating an EXISTING unallocated payment to invoices
      // is done by creating allocations directly — simplest safe path here
      // is to ask the user to record it as a fresh allocation note.
      const entries = Object.entries(allocations).filter(([, v]) => Number(v) > 0);
      if (entries.length === 0) {
        setError("Enter at least one allocation amount.");
        setSubmitting(false);
        return;
      }
      await api.post(`/api/payments/${payment.id}/allocate`, {
        allocations: entries.map(([invoiceId, v]) => ({ invoiceId, amount: Number(v) })),
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not allocate payment.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={!!payment} onClose={onClose} title={`Allocate Payment — ${formatINR(payment.unallocated)} unallocated`}>
      <form className="space-y-3" onSubmit={submit}>
        <div className="max-h-56 space-y-2 overflow-y-auto">
          {invoices.map((inv) => (
            <div key={inv.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate text-ink-soft">{inv.invoiceNumber} ({formatINR(inv.outstanding)} due)</span>
              <input
                type="number" min={0} step="0.01" max={Math.min(inv.outstanding, payment.unallocated)}
                value={allocations[inv.id] ?? ""}
                onChange={(e) => setAllocations((a) => ({ ...a, [inv.id]: e.target.value }))}
                className="w-24 rounded-md border border-border bg-surface text-ink px-2 py-1 text-right outline-none focus:border-blue"
              />
            </div>
          ))}
          {invoices.length === 0 && <p className="text-xs text-ink-soft">No open invoices for this customer.</p>}
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Allocate"}
        </Button>
      </form>
    </Modal>
  );
}
