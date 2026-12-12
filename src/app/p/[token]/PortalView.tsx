"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Building2, Receipt } from "lucide-react";
import type { PortalStatement, PortalInvoice } from "@/lib/portal";

function inr(n: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
}
function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function statusLabel(i: PortalInvoice): { text: string; cls: string } {
  if (i.outstanding <= 0.01) return { text: "Paid", cls: "bg-green-50 text-green-700" };
  if (i.status === "DISPUTED") return { text: "Under review", cls: "bg-amber-50 text-amber-700" };
  if (i.daysOverdue > 0) return { text: `${i.daysOverdue}d overdue`, cls: "bg-red-50 text-red-700" };
  if (i.paid > 0) return { text: "Partly paid", cls: "bg-blue-50 text-blue-700" };
  return { text: "Due", cls: "bg-bg text-ink-soft" };
}

export function PortalView({ token, initial }: { token: string; initial: PortalStatement }) {
  const s = initial;
  const [claimFor, setClaimFor] = useState<PortalInvoice | null>(null);
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneFor, setDoneFor] = useState<string[]>([]);

  function openClaim(inv: PortalInvoice) {
    setClaimFor(inv);
    setAmount(String(Math.round(inv.outstanding)));
    setReference("");
    setNote("");
    setError(null);
  }

  async function submitClaim(e: React.FormEvent) {
    e.preventDefault();
    if (!claimFor) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/${token}/payment-claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId: claimFor.id, amount: Number(amount), paidOn, reference, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not send.");
      setDoneFor((d) => [...d, claimFor.id]);
      setClaimFor(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send.");
    } finally {
      setSubmitting(false);
    }
  }

  const open = s.invoices.filter((i) => i.outstanding > 0.01);
  const settled = s.invoices.filter((i) => i.outstanding <= 0.01);

  return (
    <main className="min-h-screen bg-bg px-4 py-8 text-ink sm:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <Building2 className="h-3.5 w-3.5" /> {s.organization.name}
              </p>
              <h1 className="mt-1 text-xl font-bold">Account statement</h1>
              <p className="text-sm text-ink-soft">
                {s.customer.businessName} · {s.customer.code}
              </p>
            </div>
            <p className="text-xs text-ink-soft">As of {fmtDate(s.generatedAt)}</p>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-border p-3">
              <p className="text-[11px] font-semibold uppercase text-ink-soft">Outstanding</p>
              <p className="mt-1 text-lg font-bold">{inr(s.totals.outstanding)}</p>
            </div>
            <div className="rounded-xl border border-border p-3">
              <p className="text-[11px] font-semibold uppercase text-ink-soft">Overdue</p>
              <p className={`mt-1 text-lg font-bold ${s.totals.overdue > 0 ? "text-red-600" : ""}`}>{inr(s.totals.overdue)}</p>
            </div>
            <div className="rounded-xl border border-border p-3">
              <p className="text-[11px] font-semibold uppercase text-ink-soft">Open invoices</p>
              <p className="mt-1 text-lg font-bold">{s.totals.openInvoices}</p>
            </div>
          </div>
        </header>

        <section className="rounded-2xl border border-border bg-surface">
          <div className="border-b border-border px-5 py-3">
            <h2 className="font-semibold">Invoices to pay</h2>
          </div>
          {open.length === 0 ? (
            <p className="px-5 py-6 text-sm text-ink-soft">Nothing outstanding — you&rsquo;re all settled up. Thank you!</p>
          ) : (
            <ul className="divide-y divide-border">
              {open.map((inv) => {
                const st = statusLabel(inv);
                const reported = doneFor.includes(inv.id);
                return (
                  <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{inv.invoiceNumber}</p>
                      <p className="text-xs text-ink-soft">
                        Dated {fmtDate(inv.invoiceDate)} · Due {fmtDate(inv.dueDate)}
                        {inv.paid > 0 && ` · ${inr(inv.paid)} received`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${st.cls}`}>{st.text}</span>
                      <span className="w-24 text-right font-bold">{inr(inv.outstanding)}</span>
                      {reported ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Reported
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openClaim(inv)}
                          className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold hover:bg-bg"
                        >
                          I&rsquo;ve paid this
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {s.recentPayments.length > 0 && (
          <section className="rounded-2xl border border-border bg-surface">
            <div className="border-b border-border px-5 py-3">
              <h2 className="font-semibold">Payments received</h2>
            </div>
            <ul className="divide-y divide-border">
              {s.recentPayments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                  <span className="flex items-center gap-2 text-ink-soft">
                    <Receipt className="h-3.5 w-3.5" /> {fmtDate(p.paymentDate)} · {p.method}
                    {p.referenceNumber && <span className="font-mono text-xs">{p.referenceNumber}</span>}
                  </span>
                  <span className="font-semibold text-green-700">{inr(p.amount)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {settled.length > 0 && (
          <details className="rounded-2xl border border-border bg-surface">
            <summary className="cursor-pointer px-5 py-3 text-sm font-semibold">Settled invoices ({settled.length})</summary>
            <ul className="divide-y divide-border border-t border-border">
              {settled.map((inv) => (
                <li key={inv.id} className="flex items-center justify-between px-5 py-2 text-sm text-ink-soft">
                  <span>
                    {inv.invoiceNumber} · {fmtDate(inv.invoiceDate)}
                  </span>
                  <span>{inr(inv.amount)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}

        <p className="text-center text-xs text-ink-soft">
          Questions about this statement? Contact {s.organization.name} directly. Powered by DuesPilot.
        </p>
      </div>

      {claimFor && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={() => setClaimFor(null)}>
          <form
            onSubmit={submitClaim}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 rounded-2xl bg-surface p-5"
          >
            <h3 className="font-semibold">Report a payment for {claimFor.invoiceNumber}</h3>
            <p className="text-xs text-ink-soft">
              This tells {s.organization.name} to look for your payment and update the statement. It does not
              process a payment.
            </p>
            <label className="block text-sm">
              <span className="font-medium">Amount paid (₹)</span>
              <input type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2" />
            </label>
            <label className="block text-sm">
              <span className="font-medium">Paid on</span>
              <input type="date" required value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2" />
            </label>
            <label className="block text-sm">
              <span className="font-medium">UTR / cheque / reference (optional)</span>
              <input value={reference} onChange={(e) => setReference(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2" />
            </label>
            <label className="block text-sm">
              <span className="font-medium">Note (optional)</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2" />
            </label>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setClaimFor(null)} className="rounded-lg border border-border px-3 py-2 text-sm">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="inline-flex items-center gap-1.5 rounded-lg bg-blue px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />} Send
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
