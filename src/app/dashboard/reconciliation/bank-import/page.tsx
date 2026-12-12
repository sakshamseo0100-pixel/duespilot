"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { ArrowLeft, UploadCloud, Loader2, CheckCircle2, AlertTriangle, Copy, HelpCircle } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { api, ApiError } from "@/lib/api-client";
import { formatINR } from "@/lib/utils";

type InvoiceSuggestion = { invoiceId: string; invoiceNumber: string; outstanding: number; allocate: number };
type Candidate = { customerId: string; businessName: string; confidence: number; reason: string };
type MatchedTxn = {
  row: number;
  date: string;
  narration: string;
  amount: number;
  reference: string | null;
  duplicateOfPaymentId: string | null;
  best: Candidate | null;
  alternatives: Candidate[];
  suggestedAllocations: InvoiceSuggestion[];
  exactInvoiceMatch: boolean;
  ambiguous: boolean;
  unallocated: number;
  disputedExactMatch: { invoiceNumber: string; outstanding: number } | null;
};
type PreviewResponse = {
  transactions: MatchedTxn[];
  skipped: { row: number; reason: string; raw: string }[];
  debitsIgnored: number;
  detectedColumns: { date: string; narration: string; credit: string };
  customers: { id: string; businessName: string; code: string | null }[];
};

type RowState = { include: boolean; customerId: string };

function band(t: MatchedTxn): "duplicate" | "high" | "low" | "none" {
  if (t.duplicateOfPaymentId) return "duplicate";
  if (!t.best) return "none";
  if (t.ambiguous) return "low";
  return t.best.confidence >= 0.8 ? "high" : "low";
}

const BAND_LABEL: Record<string, string> = {
  high: "Confident",
  low: "Check this",
  none: "No match",
  duplicate: "Already recorded",
};

export default function BankImportPage() {
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [rowState, setRowState] = useState<Record<number, RowState>>({});
  const [fileName, setFileName] = useState("");
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ imported: number; totalAmount: number; rejected: { reference: string | null; amount: number; reason: string }[] } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  function onFile(file: File) {
    setError(null);
    setResult(null);
    setPreview(null);
    setFileName(file.name);
    setParsing(true);

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = e.target?.result;
        // Both CSV and Excel go through SheetJS so one code path handles the
        // quoting, encodings and merged preamble rows that bank exports use.
        const wb = XLSX.read(data, { type: "binary", raw: false, cellDates: false });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        if (!sheet) throw new Error("That file has no sheets in it.");
        const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, blankrows: false, defval: "", raw: false });

        const res = await api.post<PreviewResponse>("/api/payments/bank-import/preview", { rows });
        setPreview(res);

        const init: Record<number, RowState> = {};
        for (const t of res.transactions) {
          const b = band(t);
          init[t.row] = {
            // Confident matches are ticked; anything the matcher is unsure
            // about starts unticked, so a careless Import books nothing
            // the owner has not actually looked at.
            include: b === "high",
            customerId: t.best?.customerId ?? "",
          };
        }
        setRowState(init);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Could not read that file.");
      } finally {
        setParsing(false);
      }
    };
    reader.onerror = () => { setError("Could not read that file."); setParsing(false); };
    reader.readAsBinaryString(file);
  }

  const txns = preview?.transactions ?? [];
  const groups = useMemo(() => {
    const g: Record<string, MatchedTxn[]> = { low: [], none: [], high: [], duplicate: [] };
    for (const t of txns) g[band(t)].push(t);
    return g;
  }, [txns]);

  const selected = txns.filter((t) => rowState[t.row]?.include && rowState[t.row]?.customerId);
  const selectedTotal = selected.reduce((s, t) => s + t.amount, 0);

  async function doImport() {
    setImporting(true);
    setError(null);
    try {
      const rows = selected.map((t) => {
        const st = rowState[t.row];
        // Allocations only travel with the customer they were computed for.
        // If the owner reassigned the row, send the money unallocated rather
        // than against another customer's bills.
        const keepAllocations = st.customerId === t.best?.customerId;
        return {
          date: t.date,
          amount: t.amount,
          narration: t.narration,
          reference: t.reference,
          customerId: st.customerId,
          allocations: keepAllocations
            ? t.suggestedAllocations.map((a) => ({ invoiceId: a.invoiceId, amount: a.allocate }))
            : [],
        };
      });
      const res = await api.post<{ imported: number; totalAmount: number; rejected: { reference: string | null; amount: number; reason: string }[] }>(
        "/api/payments/bank-import/confirm",
        { rows }
      );
      setResult(res);
      setPreview(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Import failed.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/reconciliation" className="inline-flex items-center gap-1 text-sm text-blue hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to Reconciliation
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-ink">Import a bank statement</h1>
        <p className="text-sm text-ink-soft">
          Download your statement from netbanking as CSV or Excel and drop it here. Money received is matched
          against your customers and open bills; nothing is recorded until you confirm it.
        </p>
      </div>

      {error && (
        <Card><CardBody className="flex items-start gap-2 text-sm text-error">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span>
        </CardBody></Card>
      )}

      {result && (
        <Card>
          <CardBody className="space-y-3">
            <div className="flex items-center gap-2 text-success">
              <CheckCircle2 className="h-5 w-5" />
              <p className="font-semibold">
                Recorded {result.imported} receipt{result.imported === 1 ? "" : "s"} totalling {formatINR(result.totalAmount)}.
              </p>
            </div>
            {result.rejected.length > 0 && (
              <div className="rounded-lg border border-border p-3">
                <p className="mb-1 text-sm font-semibold text-ink">{result.rejected.length} row(s) were not recorded:</p>
                <ul className="space-y-1 text-xs text-ink-soft">
                  {result.rejected.map((r, i) => (
                    <li key={i}>{r.reference ?? "(no reference)"} · {formatINR(r.amount)} — {r.reason}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex gap-2">
              <Button href="/dashboard/reconciliation">View payments</Button>
              <Button variant="outline" onClick={() => { setResult(null); setFileName(""); }}>Import another</Button>
            </div>
          </CardBody>
        </Card>
      )}

      {!preview && !result && (
        <Card>
          <CardBody>
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={parsing}
              className="flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed border-border py-12 transition hover:border-blue hover:bg-bg disabled:opacity-60"
            >
              {parsing ? <Loader2 className="h-8 w-8 animate-spin text-blue" /> : <UploadCloud className="h-8 w-8 text-ink-soft" />}
              <span className="font-semibold text-ink">{parsing ? "Reading the statement…" : "Choose a statement file"}</span>
              <span className="text-xs text-ink-soft">{fileName || "CSV or Excel (.csv, .xls, .xlsx) — HDFC, ICICI, SBI, Axis, Kotak and others"}</span>
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,.xls,.xlsx,text/csv"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }}
            />
            <div className="mt-4 flex items-start gap-2 rounded-lg bg-bg p-3 text-xs text-ink-soft">
              <HelpCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Export the statement from netbanking rather than saving a PDF — PDFs cannot be read reliably.
                Only money coming in is imported; withdrawals are ignored. If you re-upload an overlapping
                period, anything already recorded is flagged instead of being booked twice.
              </p>
            </div>
          </CardBody>
        </Card>
      )}

      {preview && (
        <>
          <Card>
            <CardBody className="flex flex-wrap items-center justify-between gap-4 text-sm">
              <div className="space-y-0.5">
                <p className="text-ink">
                  <span className="font-semibold">{txns.length}</span> credit{txns.length === 1 ? "" : "s"} found in {fileName}
                  {preview.debitsIgnored > 0 && <span className="text-ink-soft"> · {preview.debitsIgnored} withdrawal{preview.debitsIgnored === 1 ? "" : "s"} ignored</span>}
                </p>
                <p className="text-xs text-ink-soft">
                  Read from columns: {preview.detectedColumns.date} · {preview.detectedColumns.narration} · {preview.detectedColumns.credit}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-wide text-ink-soft">Selected</p>
                <p className="text-xl font-bold text-ink">{formatINR(selectedTotal)}</p>
                <p className="text-xs text-ink-soft">{selected.length} of {txns.length}</p>
              </div>
            </CardBody>
          </Card>

          {preview.skipped.length > 0 && (
            <Card><CardBody className="text-xs text-ink-soft">
              <p className="mb-1 font-semibold text-ink">{preview.skipped.length} row(s) could not be read and were left out:</p>
              <ul className="space-y-0.5">
                {preview.skipped.slice(0, 5).map((s) => <li key={s.row}>Row {s.row}: {s.reason}</li>)}
                {preview.skipped.length > 5 && <li>…and {preview.skipped.length - 5} more.</li>}
              </ul>
            </CardBody></Card>
          )}

          {(["low", "none", "high", "duplicate"] as const).map((b) =>
            groups[b].length === 0 ? null : (
              <Card key={b}>
                <CardHeader className="flex items-center justify-between">
                  <div>
                    <h2 className="font-semibold text-ink">
                      {BAND_LABEL[b]} <span className="text-ink-soft">({groups[b].length})</span>
                    </h2>
                    <p className="text-xs text-ink-soft">
                      {b === "high" && "The narration names one of your customers clearly. Ticked by default."}
                      {b === "low" && "More than one customer fits, or the name is only a partial match. Pick the right one."}
                      {b === "none" && "Nothing in the narration matches a customer. Choose one, or leave it out."}
                      {b === "duplicate" && "This reference is already on a recorded payment, so it is left out."}
                    </p>
                  </div>
                  {b !== "duplicate" && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        const allOn = groups[b].every((t) => rowState[t.row]?.include);
                        setRowState((s) => {
                          const next = { ...s };
                          for (const t of groups[b]) next[t.row] = { ...next[t.row], include: !allOn };
                          return next;
                        });
                      }}
                    >
                      {groups[b].every((t) => rowState[t.row]?.include) ? "Untick all" : "Tick all"}
                    </Button>
                  )}
                </CardHeader>
                <CardBody className="divide-y divide-border p-0">
                  {groups[b].map((t) => {
                    const st = rowState[t.row] ?? { include: false, customerId: "" };
                    const reassigned = st.customerId !== "" && st.customerId !== t.best?.customerId;
                    return (
                      <div key={t.row} className="flex flex-wrap items-start gap-3 px-4 py-3">
                        <input
                          type="checkbox"
                          checked={st.include}
                          disabled={b === "duplicate"}
                          onChange={(e) => setRowState((s) => ({ ...s, [t.row]: { ...st, include: e.target.checked } }))}
                          className="mt-1 h-4 w-4 shrink-0 accent-blue disabled:opacity-40"
                          aria-label={`Include the ${formatINR(t.amount)} credit from ${t.date}`}
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-ink">{formatINR(t.amount)}</span>
                            <span className="text-xs text-ink-soft">{t.date}</span>
                            {t.reference && (
                              <span className="inline-flex items-center gap-1 rounded bg-bg px-1.5 py-0.5 font-mono text-[11px] text-ink-soft">
                                <Copy className="h-3 w-3" />{t.reference}
                              </span>
                            )}
                            {t.exactInvoiceMatch && <Badge tone="success">Clears a bill exactly</Badge>}
                          </div>
                          <p className="break-words text-xs text-ink-soft">{t.narration || <em>(no narration)</em>}</p>
                          {t.best && <p className="text-xs text-ink-soft">{t.best.reason}.</p>}
                          {st.customerId && !reassigned && t.suggestedAllocations.length > 0 && (
                            <p className="text-xs text-ink-soft">
                              Will settle {t.suggestedAllocations.map((a) => `${a.invoiceNumber} (${formatINR(a.allocate)})`).join(", ")}
                            </p>
                          )}
                          {st.customerId && reassigned && (
                            <p className="text-xs text-warning">
                              Recorded against this customer without settling a specific bill — allocate it from the Reconciliation screen.
                            </p>
                          )}
                          {st.customerId && !reassigned && t.suggestedAllocations.length === 0 && (
                            <p className="text-xs text-ink-soft">No open bills — this will sit as an unallocated credit.</p>
                          )}
                          {st.customerId && !reassigned && t.unallocated > 0.01 && t.suggestedAllocations.length > 0 && (
                            <p className="text-xs text-warning">
                              {formatINR(t.unallocated)} of this will be left unallocated — there are no more open bills to put it against.
                            </p>
                          )}
                          {t.disputedExactMatch && (
                            <p className="text-xs text-warning">
                              This is the exact balance of {t.disputedExactMatch.invoiceNumber}, which is under dispute.
                              Disputed bills are never settled by an import — resolve the dispute to close it.
                            </p>
                          )}
                        </div>
                        <select
                          value={st.customerId}
                          disabled={b === "duplicate"}
                          onChange={(e) => setRowState((s) => ({ ...s, [t.row]: { ...st, customerId: e.target.value, include: e.target.value ? st.include : false } }))}
                          className="w-56 shrink-0 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-ink disabled:opacity-40"
                          aria-label="Customer for this receipt"
                        >
                          <option value="">— choose a customer —</option>
                          {preview.customers.map((c) => (
                            <option key={c.id} value={c.id}>{c.businessName}{c.code ? ` (${c.code})` : ""}</option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </CardBody>
              </Card>
            )
          )}

          <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4 shadow-lg">
            <p className="text-sm text-ink">
              {selected.length === 0
                ? "Nothing selected yet."
                : <>Recording <span className="font-bold">{selected.length}</span> receipt{selected.length === 1 ? "" : "s"} totalling <span className="font-bold">{formatINR(selectedTotal)}</span>.</>}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => { setPreview(null); setFileName(""); }}>Cancel</Button>
              <Button onClick={doImport} disabled={selected.length === 0 || importing}>
                {importing ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Recording…</> : `Record ${selected.length || ""} receipt${selected.length === 1 ? "" : "s"}`}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
