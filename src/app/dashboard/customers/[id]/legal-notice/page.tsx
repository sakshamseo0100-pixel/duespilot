"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Printer, Loader2, Lock } from "lucide-react";
import { api, ApiError } from "@/lib/api-client";
import { formatINR } from "@/lib/utils";
import { computeMsmeInterest } from "@/lib/msme-interest";

type LegalNoticeData = {
  organizationName: string;
  customer: {
    id: string;
    businessName: string;
    contactPerson: string;
    address: string | null;
    gstin: string | null;
  };
  invoices: {
    invoiceNumber: string;
    invoiceDate: string;
    dueDate: string;
    amount: number;
    outstanding: number;
    daysOverdue: number;
  }[];
  totalOutstanding: number;
  maxDaysOverdue: number;
};

export default function LegalNoticePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<LegalNoticeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [planLocked, setPlanLocked] = useState(false);
  const [signatoryName, setSignatoryName] = useState("");
  const [responseDays, setResponseDays] = useState(7);
  // RBI's notified "Bank Rate" — MSME Act Section 16 interest is 3x this,
  // compounded monthly. Editable because RBI revises it periodically and
  // this app has no live feed for it; defaults to the rate as of late 2026.
  const [bankRatePercent, setBankRatePercent] = useState(5.75);
  const [includeMsmeInterest, setIncludeMsmeInterest] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    api
      .get<LegalNoticeData>(`/api/customers/${id}/legal-notice`)
      .then(setData)
      .catch((err) => {
        if (err instanceof ApiError && err.body?.code === "FEATURE_NOT_AVAILABLE") {
          setPlanLocked(true);
        } else {
          setError(err instanceof Error ? err.message : "Could not load this customer.");
        }
      });
  }, [id]);

  if (planLocked) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <Lock className="mx-auto h-8 w-8 text-ink-soft" />
        <h1 className="mt-3 text-lg font-bold text-ink">Legal notice generator is a Growth-plan feature</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Upgrade your plan to generate a formal, print-ready payment demand notice for overdue customers.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <Link href="/dashboard/billing" className="rounded-lg bg-blue px-4 py-2 text-sm font-semibold text-white">
            Upgrade Plan
          </Link>
          <button onClick={() => router.back()} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-ink">
            Go back
          </button>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center text-sm text-error">{error}</div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-ink-soft" />
      </div>
    );
  }

  if (data.invoices.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-lg font-bold text-ink">No overdue invoices</h1>
        <p className="mt-2 text-sm text-ink-soft">
          {data.customer.businessName} has no overdue, unpaid invoices right now, so there&rsquo;s nothing to
          generate a notice for.
        </p>
        <Link href={`/dashboard/customers/${id}`} className="mt-5 inline-block text-sm font-semibold text-blue">
          Back to customer
        </Link>
      </div>
    );
  }

  const today = new Date();
  const deadline = new Date(today.getTime() + responseDays * 86400000);

  const msmeRows = data.invoices.map((inv) =>
    computeMsmeInterest(inv.outstanding, new Date(inv.dueDate), today, bankRatePercent)
  );
  const totalMsmeInterest = Math.round(msmeRows.reduce((s, r) => s + r.interest, 0) * 100) / 100;
  const grandTotal = Math.round((data.totalOutstanding + totalMsmeInterest) * 100) / 100;

  return (
    <div className="mx-auto max-w-3xl px-6 py-8">
      {/* Setup bar — hidden from print, used once before generating the letter */}
      <div className="print:hidden">
        <Link href={`/dashboard/customers/${id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Back to customer
        </Link>

        <div className="mt-4 rounded-xl border border-border bg-surface p-4">
          <h1 className="text-sm font-bold text-ink">Legal notice generator</h1>
          <p className="mt-1 text-xs text-ink-soft">
            This produces a standard payment-demand letter template — it is not legal advice. Review it (and
            have a lawyer review it, if this is heading toward real legal action) before sending.
          </p>

          {!ready ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-ink-soft">
                Authorized signatory name
                <input
                  value={signatoryName}
                  onChange={(e) => setSignatoryName(e.target.value)}
                  placeholder="Your name"
                  className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-semibold text-ink-soft">
                Respond within (days)
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={responseDays}
                  onChange={(e) => setResponseDays(Math.max(1, Math.min(60, Number(e.target.value) || 7)))}
                  className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
                />
              </label>
              <label className="flex items-start gap-2 sm:col-span-2 text-xs font-semibold text-ink-soft">
                <input
                  type="checkbox"
                  checked={includeMsmeInterest}
                  onChange={(e) => setIncludeMsmeInterest(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Claim interest under Section 16 of the MSME Act (3&times; the RBI bank rate, compounded
                  monthly from each invoice&apos;s due date)
                </span>
              </label>
              {includeMsmeInterest && (
                <label className="text-xs font-semibold text-ink-soft">
                  RBI bank rate (%)
                  <input
                    type="number"
                    step={0.05}
                    min={0}
                    max={20}
                    value={bankRatePercent}
                    onChange={(e) => setBankRatePercent(Math.max(0, Math.min(20, Number(e.target.value) || 0)))}
                    className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
                  />
                  <span className="mt-1 block font-normal normal-case text-ink-soft">
                    Check the current rate on rbi.org.in before sending — it changes periodically.
                  </span>
                </label>
              )}
              <button
                disabled={!signatoryName.trim()}
                onClick={() => setReady(true)}
                className="sm:col-span-2 mt-1 rounded-lg bg-blue px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Generate notice
              </button>
            </div>
          ) : (
            <div className="mt-4 flex items-center gap-3">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue px-4 py-2 text-sm font-semibold text-white"
              >
                <Printer className="h-4 w-4" /> Print / Save as PDF
              </button>
              <button onClick={() => setReady(false)} className="text-sm font-semibold text-ink-soft hover:text-ink">
                Edit details
              </button>
            </div>
          )}
        </div>
      </div>

      {/* The letter itself */}
      {ready && (
        <div className="mt-8 rounded-xl border border-border bg-white p-10 text-sm leading-relaxed text-ink print:border-none print:p-0 print:shadow-none">
          <p className="text-right">{today.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</p>

          <p className="mt-6 font-semibold">From:</p>
          <p>{data.organizationName}</p>

          <p className="mt-6 font-semibold">To:</p>
          <p>{data.customer.businessName}</p>
          {data.customer.contactPerson && <p>Attn: {data.customer.contactPerson}</p>}
          {data.customer.address && <p>{data.customer.address}</p>}
          {data.customer.gstin && <p>GSTIN: {data.customer.gstin}</p>}

          <p className="mt-8 font-bold underline">Subject: Formal demand for payment of outstanding dues</p>

          <p className="mt-4">Dear {data.customer.contactPerson || data.customer.businessName},</p>

          <p className="mt-4">
            This letter serves as a formal notice regarding outstanding payment due to {data.organizationName}{" "}
            from {data.customer.businessName}. Despite previous reminders, the following invoice(s) remain
            unpaid as of the date of this notice:
          </p>

          <table className="mt-4 w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-ink/30 text-left">
                <th className="py-1.5 pr-2">Invoice #</th>
                <th className="py-1.5 pr-2">Invoice date</th>
                <th className="py-1.5 pr-2">Due date</th>
                <th className="py-1.5 pr-2 text-right">Amount outstanding</th>
                <th className="py-1.5 text-right">Days overdue</th>
              </tr>
            </thead>
            <tbody>
              {data.invoices.map((inv) => (
                <tr key={inv.invoiceNumber} className="border-b border-ink/10">
                  <td className="py-1.5 pr-2">{inv.invoiceNumber}</td>
                  <td className="py-1.5 pr-2">{new Date(inv.invoiceDate).toLocaleDateString("en-IN")}</td>
                  <td className="py-1.5 pr-2">{new Date(inv.dueDate).toLocaleDateString("en-IN")}</td>
                  <td className="py-1.5 pr-2 text-right">{formatINR(inv.outstanding)}</td>
                  <td className="py-1.5 text-right">{inv.daysOverdue}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3} className="pt-2 text-right font-semibold">
                  Total outstanding:
                </td>
                <td colSpan={2} className="pt-2 text-right font-bold">
                  {formatINR(data.totalOutstanding)}
                </td>
              </tr>
            </tfoot>
          </table>

          {includeMsmeInterest && totalMsmeInterest > 0 && (
            <>
              <p className="mt-6">
                In addition, under Section 16 of the Micro, Small and Medium Enterprises Development Act, 2006,
                you are liable to pay interest on the delayed payment at three times the bank rate notified by
                the Reserve Bank of India ({bankRatePercent}% &times; 3 = {(bankRatePercent * 3).toFixed(2)}%
                per annum), compounded monthly with monthly rests, from the day after the due date of each
                invoice until the date of actual payment. The interest accrued as of the date of this notice is
                set out below:
              </p>
              <table className="mt-3 w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-ink/30 text-left">
                    <th className="py-1.5 pr-2">Invoice #</th>
                    <th className="py-1.5 pr-2 text-right">Outstanding</th>
                    <th className="py-1.5 pr-2 text-right">Days overdue</th>
                    <th className="py-1.5 text-right">Interest accrued</th>
                  </tr>
                </thead>
                <tbody>
                  {data.invoices.map((inv, i) => (
                    <tr key={inv.invoiceNumber} className="border-b border-ink/10">
                      <td className="py-1.5 pr-2">{inv.invoiceNumber}</td>
                      <td className="py-1.5 pr-2 text-right">{formatINR(inv.outstanding)}</td>
                      <td className="py-1.5 pr-2 text-right">{msmeRows[i].daysOverdue}</td>
                      <td className="py-1.5 text-right">{formatINR(msmeRows[i].interest)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3} className="pt-2 text-right font-semibold">
                      Total interest accrued (as of {today.toLocaleDateString("en-IN")}):
                    </td>
                    <td className="pt-2 text-right font-bold">{formatINR(totalMsmeInterest)}</td>
                  </tr>
                </tfoot>
              </table>
            </>
          )}

          <p className="mt-6">
            You are hereby requested to clear the above outstanding amount of{" "}
            <strong>
              {formatINR(includeMsmeInterest && totalMsmeInterest > 0 ? grandTotal : data.totalOutstanding)}
            </strong>{" "}
            {includeMsmeInterest && totalMsmeInterest > 0 && (
              <>(principal plus interest accrued to date) </>
            )}
            within <strong>{responseDays} days</strong> of the date of this notice, i.e. on or before{" "}
            <strong>{deadline.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</strong>.
            {includeMsmeInterest && totalMsmeInterest > 0 && (
              <> Interest will continue to accrue under Section 16 of the MSME Act until the date of actual payment.</>
            )}
          </p>

          <p className="mt-4">
            Please note that if the payment is not received within the stipulated period, we will be constrained
            to pursue all available remedies for recovery of the outstanding dues, including but not limited to
            legal proceedings, without any further notice to you. This may also result in additional costs,
            including interest and legal expenses, being added to the amount claimed.
          </p>

          <p className="mt-4">
            We trust that you will treat this matter with the urgency it deserves and settle the outstanding
            amount at the earliest, so that this matter can be resolved amicably without the need for further
            action.
          </p>

          <p className="mt-6">For {data.organizationName},</p>
          <p className="mt-10">_______________________</p>
          <p className="font-semibold">{signatoryName}</p>
          <p className="text-ink-soft">Authorized Signatory</p>

          <p className="mt-10 border-t border-ink/10 pt-3 text-xs text-ink-soft print:text-[10px]">
            This is a standard-form reminder/demand letter generated from your records in DuesPilot. It is
            provided as a template only and does not constitute legal advice.
            {includeMsmeInterest && totalMsmeInterest > 0 && (
              <> The MSME Act interest shown is calculated from the bank rate you entered and is for your reference only &mdash; it does not constitute legal or tax advice.</>
            )}{" "}
            Please have it reviewed by a qualified advocate before relying on it for any legal proceeding.
          </p>
        </div>
      )}
    </div>
  );
}
