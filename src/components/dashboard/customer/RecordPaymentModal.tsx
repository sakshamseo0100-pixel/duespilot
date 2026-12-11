"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { formatINR } from "@/lib/utils";
import { api, ApiError } from "@/lib/api-client";

const METHODS = ["NEFT", "RTGS", "IMPS", "UPI", "CHEQUE", "OTHER"];

type OpenInvoice = { id: string; invoiceNumber: string; outstanding: number };

export function RecordPaymentModal({
  open,
  customerId,
  openInvoices,
  onClose,
  onDone,
}: {
  open: boolean;
  customerId: string;
  openInvoices: OpenInvoice[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("UPI");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [ref, setRef] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedInvoice = openInvoices.find((i) => i.id === invoiceId) ?? null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      setError("Enter a valid amount.");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/api/payments", {
        customerId,
        amount: amt,
        paymentDate,
        method,
        referenceNumber: ref || undefined,
        allocations: selectedInvoice ? [{ invoiceId: selectedInvoice.id, amount: Math.min(amt, selectedInvoice.outstanding) }] : [],
      });
      setAmount("");
      setRef("");
      setInvoiceId("");
      onClose();
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not record payment.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Record Payment">
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-sm">
          <span className="font-medium text-ink">Apply to invoice</span>
          <select
            value={invoiceId}
            onChange={(e) => setInvoiceId(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          >
            <option value="">Unallocated / apply later</option>
            {openInvoices.map((i) => (
              <option key={i.id} value={i.id}>
                {i.invoiceNumber} — {formatINR(i.outstanding)} outstanding
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">Amount received</span>
          <input
            type="number"
            required
            min={1}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
          {selectedInvoice && (
            <span className="mt-1 block text-xs text-ink-soft">Outstanding on this invoice: {formatINR(selectedInvoice.outstanding)}</span>
          )}
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">Payment date</span>
          <input
            type="date"
            required
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">Payment method</span>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">UTR / reference number</span>
          <input
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            placeholder="UTR / cheque number"
            className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Record Payment"}
        </Button>
      </form>
    </Modal>
  );
}
