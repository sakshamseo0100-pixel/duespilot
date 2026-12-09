"use client";

import { useMemo, useState } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { formatINR, formatDate } from "@/lib/utils";
import { customers, outstandingOf } from "@/lib/mock-data";
import { useDashboardData } from "@/components/dashboard/DashboardDataContext";

export default function ReconciliationPage() {
  const { invoices, payments, recordPayment } = useDashboardData();
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? "");
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"NEFT" | "RTGS" | "UPI" | "Cheque" | "Cash">("NEFT");
  const [reference, setReference] = useState("");

  const openInvoices = useMemo(
    () => invoices.filter((i) => i.customerId === customerId && outstandingOf(i) > 0),
    [invoices, customerId]
  );
  const selectedInvoice = invoices.find((i) => i.id === invoiceId);
  const outstanding = selectedInvoice ? outstandingOf(selectedInvoice) : 0;
  const remainingAfter = Math.max(outstanding - (Number(amount) || 0), 0);

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card className="lg:col-span-2">
        <CardHeader>
          <h2 className="font-semibold text-ink">Record a Payment</h2>
        </CardHeader>
        <CardBody>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!selectedInvoice) return;
              const amt = Math.min(Number(amount), outstanding);
              if (amt <= 0) return;
              recordPayment(selectedInvoice.id, amt, method, reference);
              setAmount("");
              setReference("");
            }}
          >
            <label className="block text-sm">
              <span className="font-medium text-ink">Customer</span>
              <select
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  setInvoiceId("");
                }}
                className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-ink">Invoice</span>
              <select
                value={invoiceId}
                onChange={(e) => setInvoiceId(e.target.value)}
                required
                className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
              >
                <option value="" disabled>
                  Select an open invoice...
                </option>
                {openInvoices.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.invoiceNumber} — {formatINR(outstandingOf(i))} outstanding
                  </option>
                ))}
              </select>
            </label>
            {selectedInvoice && (
              <div className="rounded-lg bg-bg px-3.5 py-2.5 text-xs text-ink-soft">
                Outstanding: <strong className="text-ink">{formatINR(outstanding)}</strong> &middot; Remaining
                after this payment: <strong className="text-ink">{formatINR(remainingAfter)}</strong>
              </div>
            )}
            <label className="block text-sm">
              <span className="font-medium text-ink">Payment reference</span>
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="UTR / cheque number"
                className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
              />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="block text-sm">
                <span className="font-medium text-ink">Amount received</span>
                <input
                  type="number"
                  required
                  min={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-ink">Method</span>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as typeof method)}
                  className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                >
                  {["NEFT", "RTGS", "UPI", "Cheque", "Cash"].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <Button type="submit" className="w-full" disabled={!selectedInvoice}>
              Record &amp; Reconcile
            </Button>
          </form>
          <p className="mt-4 text-xs text-ink-soft">
            Payments recorded here are matched manually against the selected invoice. DuesPilot does
            not automatically access or match live bank transactions.
          </p>
        </CardBody>
      </Card>

      <Card className="lg:col-span-3">
        <CardHeader>
          <h2 className="font-semibold text-ink">Reconciliation History</h2>
        </CardHeader>
        <CardBody className="max-h-[560px] space-y-3 overflow-y-auto scrollbar-thin">
          {payments.map((p) => {
            const customer = customers.find((c) => c.id === p.customerId);
            const invoice = invoices.find((i) => i.id === p.invoiceId);
            return (
              <div key={p.id} className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {customer?.company} &middot; {invoice?.invoiceNumber}
                  </p>
                  <p className="text-xs text-ink-soft">
                    {p.referenceNumber} &middot; {p.method} &middot; {formatDate(p.date)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-success">{formatINR(p.amount)}</span>
                  <Badge tone={p.reconciled ? "success" : "warning"}>{p.reconciled ? "Reconciled" : "Pending review"}</Badge>
                </div>
              </div>
            );
          })}
        </CardBody>
      </Card>
    </div>
  );
}
