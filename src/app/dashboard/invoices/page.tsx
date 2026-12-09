"use client";

import { useMemo, useState } from "react";
import { Search, Download, Plus, Eye, CheckCircle2, Wallet } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { InvoiceStatusBadge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatINR, formatDate } from "@/lib/utils";
import { customers, outstandingOf, type Invoice, type InvoiceStatus } from "@/lib/mock-data";
import { useDashboardData } from "@/components/dashboard/DashboardDataContext";
import { downloadCsv } from "@/lib/csv";

const STATUSES: (InvoiceStatus | "All")[] = [
  "All",
  "Unpaid",
  "Overdue",
  "Partially Paid",
  "Paid",
  "Disputed",
  "Cancelled",
];

type SortKey = "dueDate" | "amount" | "outstanding";

export default function InvoicesPage() {
  const { invoices, markInvoiceStatus, recordPayment, addInvoice } = useDashboardData();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<(typeof STATUSES)[number]>("All");
  const [sortKey, setSortKey] = useState<SortKey>("dueDate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null);
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const rows = useMemo(() => {
    let list = invoices.map((inv) => ({
      ...inv,
      customer: customers.find((c) => c.id === inv.customerId)!,
      outstanding: outstandingOf(inv),
    }));
    if (statusFilter !== "All") list = list.filter((i) => i.status === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (i) =>
          i.invoiceNumber.toLowerCase().includes(q) ||
          i.customer.company.toLowerCase().includes(q) ||
          i.customer.name.toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      let diff = 0;
      if (sortKey === "dueDate") diff = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      if (sortKey === "amount") diff = a.amount - b.amount;
      if (sortKey === "outstanding") diff = a.outstanding - b.outstanding;
      return sortDir === "asc" ? diff : -diff;
    });
    return list;
  }, [invoices, statusFilter, search, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  function exportCsv() {
    downloadCsv(
      "duespilot-invoices.csv",
      rows.map((r) => ({
        "Invoice Number": r.invoiceNumber,
        Customer: r.customer.company,
        "Invoice Date": r.invoiceDate,
        "Due Date": r.dueDate,
        Amount: r.amount,
        "Paid Amount": r.paidAmount,
        Outstanding: r.outstanding,
        Status: r.status,
      }))
    );
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice #, customer..."
              className="w-full rounded-lg border border-border py-2 pl-9 pr-3 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as (typeof STATUSES)[number])}
            className="rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> Add Invoice
          </Button>
        </div>
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[840px] text-sm">
          <thead>
            <tr className="border-b border-border bg-bg/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
              <th className="px-4 py-3">Invoice #</th>
              <th className="px-4 py-3">Customer</th>
              <th className="cursor-pointer px-4 py-3" onClick={() => toggleSort("dueDate")}>
                Due Date {sortKey === "dueDate" && (sortDir === "asc" ? "↑" : "↓")}
              </th>
              <th className="cursor-pointer px-4 py-3 text-right" onClick={() => toggleSort("amount")}>
                Amount {sortKey === "amount" && (sortDir === "asc" ? "↑" : "↓")}
              </th>
              <th className="cursor-pointer px-4 py-3 text-right" onClick={() => toggleSort("outstanding")}>
                Outstanding {sortKey === "outstanding" && (sortDir === "asc" ? "↑" : "↓")}
              </th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0 hover:bg-bg/40">
                <td className="px-4 py-3 font-medium text-ink">{r.invoiceNumber}</td>
                <td className="max-w-[160px] truncate px-4 py-3 text-ink-soft">{r.customer.company}</td>
                <td className="px-4 py-3 text-ink-soft">{formatDate(r.dueDate)}</td>
                <td className="px-4 py-3 text-right text-ink">{formatINR(r.amount)}</td>
                <td className="px-4 py-3 text-right font-semibold text-ink">{formatINR(r.outstanding)}</td>
                <td className="px-4 py-3">
                  <InvoiceStatusBadge status={r.status} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      title="View details"
                      onClick={() => setViewInvoice(r)}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-ink-soft hover:bg-bg"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    {r.outstanding > 0 && (
                      <>
                        <button
                          title="Mark as paid"
                          onClick={() => markInvoiceStatus(r.id, "Paid")}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-success hover:bg-green-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        <button
                          title="Record partial payment"
                          onClick={() => setPayInvoice(r)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-blue hover:bg-blue-light"
                        >
                          <Wallet className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-sm text-ink-soft">
                  No invoices match your filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <ViewInvoiceModal invoice={viewInvoice} onClose={() => setViewInvoice(null)} />
      <RecordPaymentModal
        invoice={payInvoice}
        onClose={() => setPayInvoice(null)}
        onSubmit={(amount, method, ref) => {
          if (payInvoice) recordPayment(payInvoice.id, amount, method, ref);
          setPayInvoice(null);
        }}
      />
      <AddInvoiceModal open={addOpen} onClose={() => setAddOpen(false)} onAdd={addInvoice} />
    </div>
  );
}

function ViewInvoiceModal({ invoice, onClose }: { invoice: Invoice | null; onClose: () => void }) {
  if (!invoice) return null;
  const customer = customers.find((c) => c.id === invoice.customerId);
  const outstanding = outstandingOf(invoice);
  return (
    <Modal open={!!invoice} onClose={onClose} title={invoice.invoiceNumber}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <Dt label="Customer" value={customer?.company ?? ""} />
        <Dt label="Status" value={invoice.status} />
        <Dt label="Invoice Date" value={formatDate(invoice.invoiceDate)} />
        <Dt label="Due Date" value={formatDate(invoice.dueDate)} />
        <Dt label="Amount" value={formatINR(invoice.amount)} />
        <Dt label="Paid" value={formatINR(invoice.paidAmount)} />
        <Dt label="Outstanding" value={formatINR(outstanding)} />
        <Dt label="Contact" value={customer?.contactPerson ?? ""} />
      </dl>
    </Modal>
  );
}

function Dt({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="font-medium text-ink">{value}</dd>
    </div>
  );
}

function RecordPaymentModal({
  invoice,
  onClose,
  onSubmit,
}: {
  invoice: Invoice | null;
  onClose: () => void;
  onSubmit: (amount: number, method: "NEFT" | "RTGS" | "UPI" | "Cheque" | "Cash", ref: string) => void;
}) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"NEFT" | "RTGS" | "UPI" | "Cheque" | "Cash">("UPI");
  const [ref, setRef] = useState("");

  if (!invoice) return null;
  const outstanding = outstandingOf(invoice);

  return (
    <Modal open={!!invoice} onClose={onClose} title={`Record Payment — ${invoice.invoiceNumber}`}>
      <p className="text-sm text-ink-soft">Outstanding balance: <strong className="text-ink">{formatINR(outstanding)}</strong></p>
      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const amt = Math.min(Number(amount), outstanding);
          if (amt > 0) onSubmit(amt, method, ref);
          setAmount("");
          setRef("");
        }}
      >
        <label className="block text-sm">
          <span className="font-medium text-ink">Amount received</span>
          <input
            type="number"
            required
            min={1}
            max={outstanding}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">Payment method</span>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as typeof method)}
            className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          >
            {["UPI", "NEFT", "RTGS", "Cheque", "Cash"].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">Reference number (optional)</span>
          <input
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            placeholder="UTR / cheque number"
            className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        <Button type="submit" className="w-full">
          Record Payment
        </Button>
      </form>
    </Modal>
  );
}

function AddInvoiceModal({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (invoice: Invoice) => void;
}) {
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? "");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));

  return (
    <Modal open={open} onClose={onClose} title="Add Invoice">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onAdd({
            id: `INV-${Date.now()}`,
            invoiceNumber: invoiceNumber || `DP/25-26/${Math.floor(Math.random() * 9000) + 1000}`,
            customerId,
            invoiceDate,
            dueDate,
            amount: Number(amount) || 0,
            paidAmount: 0,
            status: "Unpaid",
          });
          onClose();
          setInvoiceNumber("");
          setAmount("");
        }}
      >
        <label className="block text-sm">
          <span className="font-medium text-ink">Customer</span>
          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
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
          <span className="font-medium text-ink">Invoice number (optional)</span>
          <input
            value={invoiceNumber}
            onChange={(e) => setInvoiceNumber(e.target.value)}
            placeholder="Auto-generated if left blank"
            className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium text-ink">Invoice date</span>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Due date</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
        </div>
        <label className="block text-sm">
          <span className="font-medium text-ink">Amount (₹)</span>
          <input
            type="number"
            required
            min={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        <Button type="submit" className="w-full">
          Add Invoice
        </Button>
      </form>
    </Modal>
  );
}
