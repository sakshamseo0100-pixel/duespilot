"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Search, Download, Plus, Eye, Wallet, Ban, Upload, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { InvoiceStatusBadge, statusLabel, type InvoiceEffectiveStatus } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatINR, formatDate } from "@/lib/utils";
import { downloadCsv } from "@/lib/csv";
import { api, ApiError, type InvoiceRow, type CustomerRow } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";

const STATUSES: (InvoiceEffectiveStatus | "ALL")[] = [
  "ALL", "UNPAID", "OVERDUE", "PARTIALLY_PAID", "PAID", "DISPUTED", "CANCELLED",
];

type SortKey = "dueDate" | "amount" | "invoiceDate";

const CAN_WRITE_ROLES = ["OWNER", "ADMIN", "FINANCE_MANAGER", "ACCOUNTS_EXECUTIVE"];

export default function InvoicesPage() {
  const session = useSession();
  const canWrite = CAN_WRITE_ROLES.includes(session.role);

  const [rows, setRows] = useState<InvoiceRow[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<(typeof STATUSES)[number]>("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("dueDate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const [viewInvoice, setViewInvoice] = useState<InvoiceRow | null>(null);
  const [payInvoice, setPayInvoice] = useState<InvoiceRow | null>(null);
  const [cancelInvoice, setCancelInvoice] = useState<InvoiceRow | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      params.set("sortBy", sortKey);
      params.set("sortDir", sortDir);
      const [invData, custData] = await Promise.all([
        api.get<InvoiceRow[]>(`/api/invoices?${params.toString()}`),
        api.get<CustomerRow[]>(`/api/customers`),
      ]);
      setRows(invData);
      setCustomers(custData);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load invoices.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sortKey, sortDir]);

  useEffect(() => {
    const t = setTimeout(load, 200); // debounce search typing
    return () => clearTimeout(t);
  }, [load]);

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
        Customer: r.customerName,
        "Invoice Date": r.invoiceDate.slice(0, 10),
        "Due Date": r.dueDate.slice(0, 10),
        Amount: r.amount,
        "Amount Paid": r.allocated,
        Outstanding: r.outstanding,
        Status: statusLabel[r.status],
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
                {s === "ALL" ? "All statuses" : statusLabel[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          {canWrite && (
            <>
              <Button variant="outline" size="sm" href="/dashboard/invoices/import">
                <Upload className="h-4 w-4" /> Import
              </Button>
              <Button size="sm" onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" /> Add Invoice
              </Button>
            </>
          )}
        </div>
      </Card>

      {error && (
        <Card className="border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</Card>
      )}

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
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
              <th className="px-4 py-3 text-right">Outstanding</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-sm text-ink-soft">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            )}
            {!loading &&
              rows.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0 hover:bg-bg/40">
                  <td className="px-4 py-3 font-medium text-ink">{r.invoiceNumber}</td>
                  <td className="max-w-[160px] truncate px-4 py-3 text-ink-soft">
                    <Link href={`/dashboard/customers/${r.customerId}`} className="hover:text-blue hover:underline">
                      {r.customerName}
                    </Link>
                  </td>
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
                      {canWrite && r.outstanding > 0 && r.status !== "CANCELLED" && (
                        <button
                          title="Record payment"
                          onClick={() => setPayInvoice(r)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-blue hover:bg-blue-light"
                        >
                          <Wallet className="h-4 w-4" />
                        </button>
                      )}
                      {canWrite && r.allocated === 0 && r.status !== "CANCELLED" && (
                        <button
                          title="Cancel invoice"
                          onClick={() => setCancelInvoice(r)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-error hover:bg-red-50"
                        >
                          <Ban className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            {!loading && rows.length === 0 && (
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
      <RecordPaymentModal invoice={payInvoice} onClose={() => setPayInvoice(null)} onDone={load} />
      <CancelInvoiceModal invoice={cancelInvoice} onClose={() => setCancelInvoice(null)} onDone={load} />
      <AddInvoiceModal open={addOpen} customers={customers} onClose={() => setAddOpen(false)} onDone={load} />
    </div>
  );
}

function ViewInvoiceModal({ invoice, onClose }: { invoice: InvoiceRow | null; onClose: () => void }) {
  const [detail, setDetail] = useState<(InvoiceRow & { paymentHistory: { allocationId: string; amount: number; paymentDate: string; method: string; referenceNumber: string | null }[] }) | null>(null);

  useEffect(() => {
    if (!invoice) return;
    api
      .get<typeof detail>(`/api/invoices/${invoice.id}`)
      .then(setDetail)
      .catch(() => setDetail(null));
  }, [invoice]);

  if (!invoice) return null;
  return (
    <Modal open={!!invoice} onClose={onClose} title={invoice.invoiceNumber}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <Dt label="Customer" value={invoice.customerName} />
        <Dt label="Status" value={statusLabel[invoice.status]} />
        <Dt label="Invoice Date" value={formatDate(invoice.invoiceDate)} />
        <Dt label="Due Date" value={formatDate(invoice.dueDate)} />
        <Dt label="Amount" value={formatINR(invoice.amount)} />
        <Dt label="Paid" value={formatINR(invoice.allocated)} />
        <Dt label="Outstanding" value={formatINR(invoice.outstanding)} />
        {invoice.notes && <Dt label="Notes" value={invoice.notes} />}
      </dl>
      {detail && detail.paymentHistory.length > 0 && (
        <div className="mt-4 border-t border-border pt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Payment history</p>
          <ul className="space-y-2 text-sm">
            {detail.paymentHistory.map((p) => (
              <li key={p.allocationId} className="flex items-center justify-between rounded-md bg-bg px-3 py-2">
                <span className="text-ink-soft">
                  {formatDate(p.paymentDate)} · {p.method}
                  {p.referenceNumber ? ` · ${p.referenceNumber}` : ""}
                </span>
                <span className="font-semibold text-ink">{formatINR(p.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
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
  onDone,
}: {
  invoice: InvoiceRow | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("UPI");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [ref, setRef] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!invoice) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice) return;
    setError(null);
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      setError("Enter a valid amount.");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/api/payments", {
        customerId: invoice.customerId,
        amount: amt,
        paymentDate,
        method,
        referenceNumber: ref || undefined,
        allocations: [{ invoiceId: invoice.id, amount: Math.min(amt, invoice.outstanding) }],
      });
      setAmount("");
      setRef("");
      onClose();
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not record payment.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={!!invoice} onClose={onClose} title={`Record Payment — ${invoice.invoiceNumber}`}>
      <p className="text-sm text-ink-soft">
        Outstanding balance: <strong className="text-ink">{formatINR(invoice.outstanding)}</strong>
      </p>
      <form className="mt-4 space-y-4" onSubmit={submit}>
        <label className="block text-sm">
          <span className="font-medium text-ink">Amount received</span>
          <input
            type="number"
            required
            min={1}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">Payment date</span>
          <input
            type="date"
            required
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">Payment method</span>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          >
            {["NEFT", "RTGS", "IMPS", "UPI", "CHEQUE", "OTHER"].map((m) => (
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
            className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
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

function CancelInvoiceModal({
  invoice,
  onClose,
  onDone,
}: {
  invoice: InvoiceRow | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!invoice) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.patch(`/api/invoices/${invoice.id}`, { action: "cancel", cancelReason: reason });
      setReason("");
      onClose();
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not cancel invoice.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={!!invoice} onClose={onClose} title={`Cancel Invoice — ${invoice.invoiceNumber}`}>
      <p className="text-sm text-ink-soft">
        This marks the invoice as cancelled. It cannot be undone from here, and only invoices with no
        payments allocated can be cancelled.
      </p>
      <form className="mt-4 space-y-4" onSubmit={submit}>
        <label className="block text-sm">
          <span className="font-medium text-ink">Reason for cancellation</span>
          <textarea
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Button type="submit" variant="outline" className="w-full border-red-200 text-error hover:bg-red-50" disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm Cancellation"}
        </Button>
      </form>
    </Modal>
  );
}

function AddInvoiceModal({
  open,
  customers,
  onClose,
  onDone,
}: {
  open: boolean;
  customers: CustomerRow[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [customerId, setCustomerId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const effectiveCustomerId = customerId || customers[0]?.id || "";
  const hasCustomers = customers.length > 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      await api.post("/api/invoices", {
        customerId: effectiveCustomerId,
        invoiceNumber,
        amount: Number(amount),
        invoiceDate,
        dueDate,
      });
      setInvoiceNumber("");
      setAmount("");
      onClose();
      onDone();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fields ?? {});
      } else {
        setError("Could not create invoice.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add Invoice">
      {!hasCustomers ? (
        <div className="space-y-4 text-sm">
          <p className="text-ink-soft">
            You haven&apos;t added any customers yet, so there&apos;s no one to raise an invoice against.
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
            value={effectiveCustomerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.businessName}</option>
            ))}
          </select>
          {fieldErrors.customerId && <p className="mt-1 text-xs text-error">{fieldErrors.customerId}</p>}
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">Invoice number</span>
          <input
            required
            value={invoiceNumber}
            onChange={(e) => setInvoiceNumber(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
          {fieldErrors.invoiceNumber && <p className="mt-1 text-xs text-error">{fieldErrors.invoiceNumber}</p>}
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium text-ink">Invoice date</span>
            <input
              type="date"
              required
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Due date</span>
            <input
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
            {fieldErrors.dueDate && <p className="mt-1 text-xs text-error">{fieldErrors.dueDate}</p>}
          </label>
        </div>
        <label className="block text-sm">
          <span className="font-medium text-ink">Amount (₹)</span>
          <input
            type="number"
            required
            min={1}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
          {fieldErrors.amount && <p className="mt-1 text-xs text-error">{fieldErrors.amount}</p>}
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add Invoice"}
        </Button>
      </form>
      )}
    </Modal>
  );
}
