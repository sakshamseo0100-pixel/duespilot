"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { ArrowLeft, Download, FileSpreadsheet, Loader2, UploadCloud } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/api-client";
import { parseTallyXml, type TallyParseResult } from "@/lib/tally-xml";
import { useCustomFields } from "@/components/dashboard/CustomFieldInputs";

// The fields DuesPilot needs. Matches the sample template's columns.
const TARGET_FIELDS = [
  { key: "invoiceNumber", label: "Invoice Number", required: true },
  { key: "customerName", label: "Customer Name", required: true },
  { key: "customerPhone", label: "Customer Phone", required: false },
  { key: "invoiceDate", label: "Invoice Date", required: true },
  { key: "dueDate", label: "Due Date", required: true },
  { key: "amount", label: "Amount", required: true },
  { key: "notes", label: "Notes", required: false },
] as const;
type TargetKey = (typeof TARGET_FIELDS)[number]["key"];

type Step = "upload" | "map" | "preview" | "done";

type ImportRowResult = { rowNumber: number; status: "imported" | "skipped"; error?: string; invoiceNumber?: string };

function guessMapping(headers: string[]): Record<TargetKey, string | null> {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  const mapping = {} as Record<TargetKey, string | null>;
  for (const field of TARGET_FIELDS) {
    const fieldNorm = norm(field.label);
    const match = headers.find((h) => norm(h) === fieldNorm || norm(h).includes(fieldNorm) || fieldNorm.includes(norm(h)));
    mapping[field.key] = match ?? null;
  }
  return mapping;
}

function parseDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    // Excel serial date
    const d = XLSX.SSF?.parse_date_code ? XLSX.SSF.parse_date_code(value) : null;
    if (d) return new Date(Date.UTC(d.y, d.m - 1, d.d)).toISOString().slice(0, 10);
  }
  const d = new Date(String(value));
  if (isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export default function ImportInvoicesPage() {
  const [step, setStep] = useState<Step>("upload");
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<Record<TargetKey, string | null>>(
    () => Object.fromEntries(TARGET_FIELDS.map((f) => [f.key, null])) as Record<TargetKey, string | null>
  );
  const [parseError, setParseError] = useState<string | null>(null);
  const [tally, setTally] = useState<TallyParseResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<{ totalRows: number; imported: number; skipped: number; results: ImportRowResult[] } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { defs: customDefs } = useCustomFields("INVOICE");
  // Custom fields are mapped by key, kept separate from the built-in
  // mapping so a field added later cannot collide with a core column name.
  const [customMapping, setCustomMapping] = useState<Record<string, string | null>>({});

  function onFile(file: File) {
    setParseError(null);
    setTally(null);
    setFileName(file.name);
    const reader = new FileReader();

    // Tally XML export: parse into the same row shape as the sheet importer,
    // with the column mapping already done, so the user goes straight to
    // the preview. Everything downstream (validation, duplicates, customer
    // auto-create, plan limits) is shared with the Excel path.
    if (/\.xml$/i.test(file.name)) {
      reader.onload = (e) => {
        try {
          const parsed = parseTallyXml(String(e.target?.result ?? ""));
          const COLS: Record<TargetKey, string> = {
            invoiceNumber: "Invoice Number",
            customerName: "Customer Name",
            customerPhone: "Customer Phone",
            invoiceDate: "Invoice Date",
            dueDate: "Due Date",
            amount: "Amount",
            notes: "Notes",
          };
          setHeaders(Object.values(COLS));
          setRawRows(
            parsed.rows.map((r) => ({
              [COLS.invoiceNumber]: r.invoiceNumber,
              [COLS.customerName]: r.customerName,
              [COLS.customerPhone]: r.customerPhone,
              [COLS.invoiceDate]: r.invoiceDate,
              [COLS.dueDate]: r.dueDate,
              [COLS.amount]: r.amount,
              [COLS.notes]: r.notes,
            }))
          );
          setMapping(COLS);
          setTally(parsed);
          setStep("preview");
        } catch (err) {
          setParseError(err instanceof Error ? err.message : "Could not read this Tally XML file.");
        }
      };
      reader.readAsText(file);
      return;
    }

    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        const wb = XLSX.read(data, { type: "binary", cellDates: false });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
        if (json.length === 0) {
          setParseError("This file has no data rows.");
          return;
        }
        const hdrs = Object.keys(json[0]);
        setHeaders(hdrs);
        setRawRows(json);
        setMapping(guessMapping(hdrs));
        // Offer a best guess for custom fields too, by matching the header
        // against the field's own label.
        const normalize = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
        setCustomMapping(
          Object.fromEntries(
            customDefs.map((d) => {
              const target = normalize(d.label);
              const hit = hdrs.find((h) => normalize(h) === target);
              return [d.key, hit ?? null];
            })
          )
        );
        setStep("map");
      } catch {
        setParseError("Could not read this file. Please upload a .csv or .xlsx file exported from Excel.");
      }
    };
    reader.readAsBinaryString(file);
  }

  const mappedRows = rawRows.map((row, idx) => {
    const get = (key: TargetKey) => {
      const col = mapping[key];
      return col ? row[col] : "";
    };
    return {
      rowNumber: idx + 2, // +1 for header row, +1 for 1-indexing
      invoiceNumber: String(get("invoiceNumber") ?? "").trim(),
      customerName: String(get("customerName") ?? "").trim(),
      customerPhone: String(get("customerPhone") ?? "").trim(),
      invoiceDate: parseDate(get("invoiceDate")),
      dueDate: parseDate(get("dueDate")),
      amount: get("amount"),
      notes: String(get("notes") ?? "").trim(),
      customFields: Object.fromEntries(
        customDefs.flatMap((d) => {
          const col = customMapping[d.key];
          return col ? ([[d.key, row[col] ?? ""]] as [string, unknown][]) : [];
        })
      ),
    };
  });

  const requiredMapped = TARGET_FIELDS.filter((f) => f.required).every((f) => mapping[f.key]);

  async function doImport() {
    setImporting(true);
    try {
      const result = await api.post<{ totalRows: number; imported: number; skipped: number; results: ImportRowResult[] }>(
        "/api/invoices/import/commit",
        { rows: mappedRows, allowMissingPhone: Boolean(tally) }
      );
      setSummary(result);
      setStep("done");
    } catch (err) {
      setParseError(err instanceof ApiError ? err.message : "Import failed.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <Link href="/dashboard/invoices" className="flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Back to invoices
        </Link>
        <Link href="/api/invoices/import/template" className="flex items-center gap-1.5 text-sm font-medium text-blue hover:underline">
          <Download className="h-4 w-4" /> Download sample template
        </Link>
      </div>

      <Card className="p-6">
        <StepIndicator step={step} />

        {step === "upload" && (
          <div
            className="mt-6 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border bg-bg/50 px-6 py-16 text-center"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) onFile(f);
            }}
          >
            <FileSpreadsheet className="h-10 w-10 text-ink-soft" />
            <p className="text-sm font-medium text-ink">Drag and drop your Excel, CSV or Tally XML file here</p>
            <p className="text-xs text-ink-soft">or</p>
            <Button size="sm" onClick={() => fileInput.current?.click()}>
              <UploadCloud className="h-4 w-4" /> Choose a file
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,.xlsx,.xls,.xml"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onFile(f);
              }}
            />
            {parseError && <p className="mt-2 text-sm text-error">{parseError}</p>}
            <div className="mt-6 w-full max-w-lg rounded-lg border border-border bg-surface p-3 text-left text-xs text-ink-soft">
              <p className="font-semibold text-ink">Coming from Tally?</p>
              <p className="mt-1">
                In Tally, open <strong>Display → Account Books → Sales Register</strong> (or Day Book), set the
                period, press <strong>Alt+E (Export)</strong>, choose format <strong>XML</strong>, and upload the
                file here. Sales vouchers become invoices; party names become customers (you can add phone
                numbers afterwards). BUSY users: export to Excel and upload that instead.
              </p>
            </div>
          </div>
        )}

        {step === "map" && (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-ink-soft">
              <strong className="text-ink">{fileName}</strong> — {rawRows.length} row(s) found. Match each
              DuesPilot field to a column from your file.
            </p>
            <div className="space-y-3">
              {TARGET_FIELDS.map((f) => (
                <div key={f.key} className="flex items-center justify-between gap-4 rounded-lg border border-border p-3">
                  <span className="text-sm font-medium text-ink">
                    {f.label} {f.required && <span className="text-error">*</span>}
                  </span>
                  <select
                    value={mapping[f.key] ?? ""}
                    onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value || null }))}
                    className="w-56 rounded-lg border border-border bg-surface text-ink px-3 py-1.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                  >
                    <option value="">— Not mapped —</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
              ))}

              {customDefs.length > 0 && (
                <>
                  <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Your fields</p>
                  {customDefs.map((d) => (
                    <div key={d.key} className="flex items-center justify-between gap-4 rounded-lg border border-border p-3">
                      <span className="text-sm font-medium text-ink">
                        {d.label} {d.required && <span className="text-error">*</span>}
                        <span className="ml-1 text-xs font-normal text-ink-soft">
                          ({d.type === "SELECT" ? d.options.join(" / ") : d.type.toLowerCase()})
                        </span>
                      </span>
                      <select
                        value={customMapping[d.key] ?? ""}
                        onChange={(e) => setCustomMapping((m) => ({ ...m, [d.key]: e.target.value || null }))}
                        className="w-56 rounded-lg border border-border bg-surface text-ink px-3 py-1.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                      >
                        <option value="">— Not mapped —</option>
                        {headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </>
              )}
            </div>
            {!requiredMapped && (
              <p className="text-sm text-warning">Map all required fields (marked *) to continue.</p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setStep("upload")}>Back</Button>
              <Button disabled={!requiredMapped} onClick={() => setStep("preview")}>Preview</Button>
            </div>
          </div>
        )}

        {step === "preview" && (
          <div className="mt-6 space-y-4">
            {tally && (
              <div className="rounded-lg border border-blue-light bg-blue-light/30 p-3 text-xs text-ink">
                <p className="font-semibold">
                  Tally export read{tally.companyName ? ` — ${tally.companyName}` : ""}: {tally.vouchersSeen} voucher(s),{" "}
                  {tally.salesVouchers} sales, {tally.rows.length} ready to import.
                </p>
                <p className="mt-1 text-ink-soft">
                  Due dates use each bill&rsquo;s credit period from Tally, or 30 days when none is set. New
                  customers are created from the party name — add their phone/email on the customer page
                  afterwards so reminders can reach them.
                </p>
                {tally.skipped.length > 0 && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-ink-soft">{tally.skipped.length} voucher(s) skipped</summary>
                    <ul className="mt-1 list-disc pl-5 text-ink-soft">
                      {tally.skipped.slice(0, 20).map((sk, i) => (
                        <li key={i}>{sk.voucher}: {sk.reason}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            )}
            <p className="text-sm text-ink-soft">
              Review the first rows below. Rows with a problem are flagged in red — fix the mapping or the
              source file and re-upload if needed, or continue to import just the valid rows.
            </p>
            <div className="max-h-96 overflow-auto rounded-lg border border-border">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-bg">
                  <tr>
                    <th className="px-2 py-2 text-left">Row</th>
                    <th className="px-2 py-2 text-left">Invoice #</th>
                    <th className="px-2 py-2 text-left">Customer</th>
                    <th className="px-2 py-2 text-left">Invoice Date</th>
                    <th className="px-2 py-2 text-left">Due Date</th>
                    <th className="px-2 py-2 text-right">Amount</th>
                    <th className="px-2 py-2 text-left">Issue</th>
                  </tr>
                </thead>
                <tbody>
                  {mappedRows.map((r) => {
                    const issue =
                      !r.invoiceNumber ? "Missing invoice number" :
                      !r.customerName ? "Missing customer name" :
                      !r.invoiceDate ? "Invalid/missing invoice date" :
                      !r.dueDate ? "Invalid/missing due date" :
                      !r.amount || isNaN(Number(r.amount)) || Number(r.amount) <= 0 ? "Invalid amount" :
                      null;
                    return (
                      <tr key={r.rowNumber} className={issue ? "bg-red-50" : "border-t border-border"}>
                        <td className="px-2 py-1.5">{r.rowNumber}</td>
                        <td className="px-2 py-1.5">{r.invoiceNumber || "—"}</td>
                        <td className="px-2 py-1.5">{r.customerName || "—"}</td>
                        <td className="px-2 py-1.5">{r.invoiceDate || "—"}</td>
                        <td className="px-2 py-1.5">{r.dueDate || "—"}</td>
                        <td className="px-2 py-1.5 text-right">{r.amount ? String(r.amount) : "—"}</td>
                        <td className="px-2 py-1.5 text-error">{issue ?? ""}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-ink-soft">
              {mappedRows.filter((r) => r.invoiceNumber && r.customerName && r.invoiceDate && r.dueDate && r.amount).length} of{" "}
              {mappedRows.length} rows look ready. Rows that fail validation or duplicate an existing invoice will be
              skipped (not silently — each will show the exact reason in the import summary).
            </p>
            {parseError && <p className="text-sm text-error">{parseError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setStep("map")}>Back</Button>
              <Button onClick={doImport} disabled={importing}>
                {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : `Import ${mappedRows.length} rows`}
              </Button>
            </div>
          </div>
        )}

        {step === "done" && summary && (
          <div className="mt-6 space-y-4">
            <div className="grid grid-cols-3 gap-4 text-center">
              <div className="rounded-lg bg-bg p-4">
                <p className="text-2xl font-bold text-ink">{summary.totalRows}</p>
                <p className="text-xs text-ink-soft">Rows in file</p>
              </div>
              <div className="rounded-lg bg-green-50 p-4">
                <p className="text-2xl font-bold text-success">{summary.imported}</p>
                <p className="text-xs text-ink-soft">Imported</p>
              </div>
              <div className="rounded-lg bg-red-50 p-4">
                <p className="text-2xl font-bold text-error">{summary.skipped}</p>
                <p className="text-xs text-ink-soft">Skipped</p>
              </div>
            </div>
            {summary.skipped > 0 && (
              <div className="max-h-72 overflow-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-bg">
                    <tr>
                      <th className="px-2 py-2 text-left">Row</th>
                      <th className="px-2 py-2 text-left">Invoice #</th>
                      <th className="px-2 py-2 text-left">Reason skipped</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.results.filter((r) => r.status === "skipped").map((r) => (
                      <tr key={r.rowNumber} className="border-t border-border">
                        <td className="px-2 py-1.5">{r.rowNumber}</td>
                        <td className="px-2 py-1.5">{r.invoiceNumber || "—"}</td>
                        <td className="px-2 py-1.5 text-error">{r.error}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button href="/dashboard/invoices">Go to Invoices</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

function StepIndicator({ step }: { step: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: "upload", label: "1. Upload" },
    { key: "map", label: "2. Map columns" },
    { key: "preview", label: "3. Preview & validate" },
    { key: "done", label: "4. Summary" },
  ];
  const idx = steps.findIndex((s) => s.key === step);
  return (
    <div className="flex items-center gap-2 text-xs font-medium">
      {steps.map((s, i) => (
        <span key={s.key} className={i <= idx ? "text-blue" : "text-ink-soft"}>
          {s.label}
          {i < steps.length - 1 && <span className="mx-2 text-border">→</span>}
        </span>
      ))}
    </div>
  );
}
