"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { ArrowLeft, Loader2, UploadCloud, CheckCircle2, HelpCircle } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/api-client";
import { useCustomFields } from "@/components/dashboard/CustomFieldInputs";

const TARGET_FIELDS = [
  { key: "businessName", label: "Business name", required: true },
  { key: "externalId", label: "Their ID / code", required: false, hint: "Used so a re-run never adds the same customer twice." },
  { key: "contactPerson", label: "Contact person", required: false },
  { key: "phone", label: "Phone", required: false },
  { key: "email", label: "Email", required: false },
  { key: "gstin", label: "GSTIN", required: false },
  { key: "city", label: "City", required: false },
  { key: "billingAddress", label: "Billing address", required: false },
  { key: "paymentTermsDays", label: "Payment terms (days)", required: false },
  { key: "creditLimit", label: "Credit limit", required: false },
  { key: "notes", label: "Notes", required: false },
] as const;
type TargetKey = (typeof TARGET_FIELDS)[number]["key"];

type Step = "upload" | "map" | "done";

type RowResult = { rowNumber: number; status: "imported" | "skipped"; error?: string; businessName?: string };

// Headers people actually have. HubSpot exports "Company name", Tally
// "Party Name", Zoho "Account Name" — matching only our own wording would
// leave almost every real file unmapped.
const SYNONYMS: Record<TargetKey, string[]> = {
  businessName: ["businessname", "companyname", "company", "name", "accountname", "partyname", "customername", "ledgername", "firm"],
  externalId: ["id", "recordid", "customerid", "contactid", "code", "customercode", "accountid"],
  contactPerson: ["contactperson", "contactname", "firstname", "fullname", "person", "owner", "primarycontact"],
  phone: ["phone", "phonenumber", "mobile", "mobilenumber", "contactnumber", "whatsapp", "mobilephone"],
  email: ["email", "emailaddress", "mail", "workemail"],
  gstin: ["gstin", "gst", "gstno", "gstnumber", "taxid", "tin"],
  city: ["city", "town", "location"],
  billingAddress: ["billingaddress", "address", "addressline1", "street", "mailingaddress"],
  paymentTermsDays: ["paymentterms", "paymenttermsdays", "creditdays", "terms", "creditperiod"],
  creditLimit: ["creditlimit", "limit"],
  notes: ["notes", "note", "remarks", "description", "comment"],
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Score every header against every field and assign the strongest first,
 * rather than filling fields in order — otherwise a loose match steals a
 * column from an exact one ("Contact Name" taken by Business name because
 * it contains "name").
 */
function guessMapping(headers: string[]): Record<TargetKey, string | null> {
  const scored: { key: TargetKey; header: string; score: number }[] = [];
  for (const f of TARGET_FIELDS) {
    for (const h of headers) {
      const n = norm(h);
      if (!n) continue;
      let best = 0;
      for (const w of SYNONYMS[f.key]) {
        const sc = n === w ? w.length + 100 : n.includes(w) ? w.length : 0;
        if (sc > best) best = sc;
      }
      if (best > 0) scored.push({ key: f.key, header: h, score: best });
    }
  }
  scored.sort((a, b) => b.score - a.score);

  const out = Object.fromEntries(TARGET_FIELDS.map((f) => [f.key, null])) as Record<TargetKey, string | null>;
  const used = new Set<string>();
  for (const s of scored) {
    if (out[s.key] || used.has(s.header)) continue;
    out[s.key] = s.header;
    used.add(s.header);
  }
  return out;
}

export default function ImportCustomersPage() {
  const [step, setStep] = useState<Step>("upload");
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<Record<TargetKey, string | null>>(
    () => Object.fromEntries(TARGET_FIELDS.map((f) => [f.key, null])) as Record<TargetKey, string | null>
  );
  const [customMapping, setCustomMapping] = useState<Record<string, string | null>>({});
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<{ totalRows: number; imported: number; skipped: number; results: RowResult[] } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { defs: customDefs } = useCustomFields("CUSTOMER");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");

  // Shared by every input path (spreadsheet file, JSON file, pasted text) so
  // the mapping step behaves identically regardless of where the rows came
  // from — the point of "any platform, any format" is that it all lands in
  // the same place from here.
  function applyParsedRows(json: Record<string, unknown>[]) {
    if (!json.length) {
      setParseError("That didn't have any rows under its header line.");
      return;
    }
    const hdrs = Array.from(json.reduce((set, row) => { Object.keys(row).forEach((k) => set.add(k)); return set; }, new Set<string>()));
    setHeaders(hdrs);
    setRawRows(json);
    setMapping(guessMapping(hdrs));
    setCustomMapping(
      Object.fromEntries(
        customDefs.map((d) => [d.key, hdrs.find((h) => norm(h) === norm(d.label)) ?? null])
      )
    );
    setStep("map");
  }

  // Common wrapper keys platforms export JSON under, tried in order so a
  // raw array isn't the only shape accepted (HubSpot/Zoho-style exports
  // often nest the list one level down under "data", "results", etc.).
  function unwrapJsonRecords(parsed: unknown): Record<string, unknown>[] | null {
    if (Array.isArray(parsed)) return parsed as Record<string, unknown>[];
    if (parsed && typeof parsed === "object") {
      for (const key of ["data", "rows", "records", "results", "contacts", "customers", "items"]) {
        const v = (parsed as Record<string, unknown>)[key];
        if (Array.isArray(v)) return v as Record<string, unknown>[];
      }
    }
    return null;
  }

  function onFile(file: File) {
    setParseError(null);
    setFileName(file.name);
    const isJson = /\.json$/i.test(file.name) || file.type === "application/json";
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        if (isJson) {
          const parsed = JSON.parse(String(e.target?.result));
          const records = unwrapJsonRecords(parsed);
          if (!records) {
            setParseError("That JSON file needs to be a list of records (or hold one under a \"data\"/\"records\" key).");
            return;
          }
          applyParsedRows(records.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v ?? ""]))));
          return;
        }
        const wb = XLSX.read(e.target?.result, { type: "binary", raw: false });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        if (!sheet) throw new Error("no sheet");
        const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
        applyParsedRows(json);
      } catch {
        setParseError(
          isJson
            ? "Could not read that JSON file — check it is valid JSON."
            : "Could not read this file. Any spreadsheet export works — .csv, .tsv, .xls, .xlsx or similar — or paste the data instead below."
        );
      }
    };
    if (isJson) reader.readAsText(file);
    else reader.readAsBinaryString(file);
  }

  // For data copied straight out of a spreadsheet, a CRM's own table view,
  // or anywhere else that doesn't export a file — paste it in as text and
  // skip the file step entirely. Tab-separated (the clipboard format every
  // spreadsheet app uses) is tried first, falling back to comma-separated.
  function onPaste() {
    setParseError(null);
    const text = pasteText.trim();
    if (!text) { setParseError("Paste some rows first — the header line, then one row per line."); return; }
    try {
      // SheetJS auto-detects the delimiter (tab, comma, semicolon) when
      // parsing a plain string, so pasted Excel/Sheets/CRM rows — tab or
      // comma separated — both work without specifying one.
      const wb = XLSX.read(text, { type: "string", raw: false });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      setFileName("Pasted data");
      applyParsedRows(json);
    } catch {
      setParseError("Could not make sense of that — paste the header row first, then one row of data per line.");
    }
  }

  const mappedRows = rawRows.map((row, idx) => {
    const get = (k: TargetKey) => {
      const col = mapping[k];
      return col ? row[col] : "";
    };
    return {
      rowNumber: idx + 2,
      ...Object.fromEntries(TARGET_FIELDS.map((f) => [f.key, String(get(f.key) ?? "").trim()])),
      customFields: Object.fromEntries(
        customDefs.flatMap((d) => {
          const col = customMapping[d.key];
          return col ? ([[d.key, row[col] ?? ""]] as [string, unknown][]) : [];
        })
      ),
    };
  });

  const ready = Boolean(mapping.businessName);

  async function doImport() {
    setImporting(true);
    try {
      const res = await api.post<{ totalRows: number; imported: number; skipped: number; results: RowResult[] }>(
        "/api/customers/import/commit",
        { rows: mappedRows }
      );
      setSummary(res);
      setStep("done");
    } catch (err) {
      setParseError(err instanceof ApiError ? err.message : "Import failed.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/customers" className="inline-flex items-center gap-1 text-sm text-blue hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to Customers
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-ink">Import customers</h1>
        <p className="max-w-2xl text-sm text-ink-soft">
          Export a contact or ledger list from whatever you use — HubSpot, Zoho, Tally, Busy, a spreadsheet you
          keep by hand — and upload it here. Nothing to connect and nothing to install.
        </p>
      </div>

      {parseError && <Card><CardBody className="text-sm text-error">{parseError}</CardBody></Card>}

      {step === "upload" && (
        <Card>
          <CardBody>
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed border-border py-12 transition hover:border-blue hover:bg-bg"
            >
              <UploadCloud className="h-8 w-8 text-ink-soft" />
              <span className="font-semibold text-ink">Choose a file</span>
              <span className="text-xs text-ink-soft">
                {fileName || "Any spreadsheet export or JSON — .csv, .xls, .xlsx, .tsv, .json and more"}
              </span>
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,.tsv,.txt,.xls,.xlsx,.xlsm,.xlsb,.ods,.json,text/csv,application/json"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }}
            />

            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => setPasteOpen((v) => !v)}
                className="text-xs font-semibold text-blue hover:underline"
              >
                {pasteOpen ? "Hide paste option" : "No file handy? Paste the data instead"}
              </button>
            </div>

            {pasteOpen && (
              <div className="mt-3 space-y-2">
                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={6}
                  placeholder={"Business name\tPhone\tCity\nAcme Traders\t9876543210\tPune"}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                />
                <p className="text-xs text-ink-soft">
                  Copy rows straight out of Excel, Google Sheets, or any CRM&apos;s own table view (including the
                  header row) and paste them here — tab or comma separated both work.
                </p>
                <div className="flex justify-end">
                  <Button onClick={onPaste} disabled={!pasteText.trim()}>Use pasted data</Button>
                </div>
              </div>
            )}

            <div className="mt-4 flex items-start gap-2 rounded-lg bg-bg p-3 text-xs text-ink-soft">
              <HelpCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Only the business name is required — everything else is optional and can be filled in later.
                Include your own ID or customer code if you have one: a second import of the same file then
                skips what is already here instead of creating duplicates.
              </p>
            </div>
          </CardBody>
        </Card>
      )}

      {step === "map" && (
        <Card>
          <CardBody className="space-y-4">
            <p className="text-sm text-ink-soft">
              <strong className="text-ink">{fileName}</strong> — {rawRows.length} row(s) found. Match your
              columns to ours; we have guessed the ones we recognise.
            </p>

            <div className="space-y-3">
              {TARGET_FIELDS.map((f) => (
                <div key={f.key} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
                  <span className="text-sm">
                    <span className="font-medium text-ink">{f.label}</span>
                    {f.required && <span className="ml-0.5 text-error">*</span>}
                    {"hint" in f && f.hint && <span className="ml-2 text-xs text-ink-soft">{f.hint}</span>}
                  </span>
                  <select
                    value={mapping[f.key] ?? ""}
                    onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value || null }))}
                    aria-label={`Column for ${f.label}`}
                    className="w-56 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-ink"
                  >
                    <option value="">— Not mapped —</option>
                    {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </div>
              ))}

              {customDefs.length > 0 && (
                <>
                  <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Your fields</p>
                  {customDefs.map((d) => (
                    <div key={d.key} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
                      <span className="text-sm font-medium text-ink">
                        {d.label}
                        <span className="ml-1 text-xs font-normal text-ink-soft">
                          ({d.type === "SELECT" ? d.options.join(" / ") : d.type.toLowerCase()})
                        </span>
                      </span>
                      <select
                        value={customMapping[d.key] ?? ""}
                        onChange={(e) => setCustomMapping((m) => ({ ...m, [d.key]: e.target.value || null }))}
                        aria-label={`Column for ${d.label}`}
                        className="w-56 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-ink"
                      >
                        <option value="">— Not mapped —</option>
                        {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                      </select>
                    </div>
                  ))}
                </>
              )}
            </div>

            {!ready && <p className="text-sm text-warning">Map the business name column to continue.</p>}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setStep("upload")}>Back</Button>
              <Button onClick={doImport} disabled={!ready || importing}>
                {importing ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Importing…</> : `Import ${rawRows.length} customer${rawRows.length === 1 ? "" : "s"}`}
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      {step === "done" && summary && (
        <Card>
          <CardBody className="space-y-4">
            <div className="flex items-center gap-2 text-success">
              <CheckCircle2 className="h-5 w-5" />
              <p className="font-semibold">
                Imported {summary.imported} of {summary.totalRows} row{summary.totalRows === 1 ? "" : "s"}.
              </p>
            </div>

            {summary.skipped > 0 && (
              <div className="rounded-lg border border-border p-3">
                <p className="mb-2 text-sm font-semibold text-ink">
                  {summary.skipped} row{summary.skipped === 1 ? "" : "s"} were not imported:
                </p>
                <ul className="space-y-1 text-xs text-ink-soft">
                  {summary.results.filter((r) => r.status === "skipped").slice(0, 25).map((r) => (
                    <li key={r.rowNumber}>Row {r.rowNumber}{r.businessName ? ` (${r.businessName})` : ""} — {r.error}</li>
                  ))}
                  {summary.skipped > 25 && <li>…and {summary.skipped - 25} more.</li>}
                </ul>
              </div>
            )}

            <div className="flex gap-2">
              <Button href="/dashboard/customers">View customers</Button>
              <Button variant="outline" onClick={() => { setStep("upload"); setSummary(null); setFileName(""); }}>
                Import another file
              </Button>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
