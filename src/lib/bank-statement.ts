// Bank statement import.
//
// Owners download a statement from their bank's netbanking and drop it here.
// Nothing about this touches a third party: it is a file the owner already
// has, parsed in the browser, matched against their own invoices.
//
// The hard part is that no two Indian banks agree on a format. HDFC writes
// "Deposit Amt.", ICICI writes "Deposit Amount (INR)", SBI writes "Credit",
// Axis writes "CR", Kotak splits debit/credit into one signed column. Dates
// are dd/mm/yy, dd/mm/yyyy or dd-MMM-yyyy depending on the bank and the
// decade. So instead of a per-bank template we detect columns by what their
// headers contain, and we find the header row by scanning rather than
// assuming row 1 — every bank puts account-holder preamble above it.

export type BankTxn = {
  /** Row number in the original file, for error messages. */
  row: number;
  date: string; // ISO yyyy-mm-dd
  narration: string;
  amount: number; // always positive; debits are dropped before this point
  /** UTR / RRN / cheque no. pulled out of the narration, when present. */
  reference: string | null;
};

export type ParsedStatement = {
  transactions: BankTxn[];
  /** Credits we could read but whose date we could not. */
  skipped: { row: number; reason: string; raw: string }[];
  /** Debit rows, counted but never imported — money going out is not a receipt. */
  debitsIgnored: number;
  detectedColumns: { date: string; narration: string; credit: string };
};

// ---------------------------------------------------------------------------
// Column detection
// ---------------------------------------------------------------------------

const DATE_HINTS = ["txn date", "transaction date", "value date", "date", "tran date", "post date"];
const NARRATION_HINTS = ["narration", "description", "particulars", "remarks", "transaction remarks", "details"];
const CREDIT_HINTS = ["deposit amt", "deposit amount", "credit amt", "credit amount", "credit", "deposit", "cr amount", "cr"];
const DEBIT_HINTS = ["withdrawal amt", "withdrawal amount", "debit amt", "debit amount", "withdrawal", "debit", "dr amount", "dr"];

function norm(s: string): string {
  return s.toLowerCase().replace(/[._()\[\]/\\]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Score a header cell against a hint list. Longer hints win so that
 * "deposit amt" beats a bare "amt", and "value date" beats "date".
 */
function matchHint(header: string, hints: string[]): number {
  const h = norm(header);
  if (!h) return 0;
  let best = 0;
  for (const hint of hints) {
    if (h === hint) best = Math.max(best, hint.length + 100); // exact wins outright
    else if (h.includes(hint)) best = Math.max(best, hint.length);
  }
  return best;
}

/**
 * Find the real header row. Banks put 5-15 lines of account preamble above
 * it, so we take the first row that yields both a date-ish and an amount-ish
 * column. We scan a generous 40 rows — ICICI's preamble is long.
 */
function findHeaderRow(rows: string[][]): number {
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const r = rows[i];
    if (!r || r.length < 3) continue;
    const hasDate = r.some((c) => matchHint(c, DATE_HINTS) > 0);
    const hasMoney = r.some((c) => matchHint(c, CREDIT_HINTS) > 0 || matchHint(c, DEBIT_HINTS) > 0);
    if (hasDate && hasMoney) return i;
  }
  return -1;
}

function pickColumn(header: string[], hints: string[], exclude: number[] = []): number {
  let bestIdx = -1;
  let bestScore = 0;
  header.forEach((cell, i) => {
    if (exclude.includes(i)) return;
    const s = matchHint(cell, hints);
    if (s > bestScore) { bestScore = s; bestIdx = i; }
  });
  return bestIdx;
}

// ---------------------------------------------------------------------------
// Value parsing
// ---------------------------------------------------------------------------

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

/**
 * Indian bank dates, in the three shapes that actually appear:
 * 01/04/2025, 01-04-25, 01-Apr-2025. Day always comes first — no bank
 * statement sold in India is month-first, so we do not guess.
 *
 * Two-digit years: 70-99 are 1900s, everything else 2000s. A bank statement
 * from 1970 is not a thing, but neither is one from 2070, and this is the
 * convention the rest of the ecosystem uses.
 */
export function parseBankDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  // dd-MMM-yyyy / dd MMM yy
  const m1 = s.match(/^(\d{1,2})[-\s/]([A-Za-z]{3,})[-\s/](\d{2,4})$/);
  if (m1) {
    const mo = MONTHS[m1[2].slice(0, 3).toLowerCase()];
    if (!mo) return null;
    return iso(Number(m1[1]), mo, expandYear(Number(m1[3])));
  }

  // dd/mm/yyyy, dd-mm-yy, dd.mm.yyyy
  const m2 = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m2) return iso(Number(m2[1]), Number(m2[2]), expandYear(Number(m2[3])));

  // yyyy-mm-dd (rare, but some exports normalize to it)
  const m3 = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m3) return iso(Number(m3[3]), Number(m3[2]), Number(m3[1]));

  return null;
}

function expandYear(y: number): number {
  if (y >= 1000) return y;
  return y >= 70 ? 1900 + y : 2000 + y;
}

function iso(d: number, m: number, y: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  // Reject impossible days (31 Feb) rather than letting Date roll them over
  // into the next month and silently book a payment on the wrong day.
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCDate() !== d || dt.getUTCMonth() !== m - 1) return null;
  return dt.toISOString().slice(0, 10);
}

/**
 * Amounts arrive as "1,23,456.78", "1234.00 Cr", "(500.00)" or blank.
 * Returns null for blank/zero so a row's credit column can be told apart
 * from a genuine zero.
 */
export function parseAmount(raw: string): number | null {
  if (!raw) return null;
  let s = raw.trim();
  if (!s || s === "-" || s === "—") return null;
  const bracketed = /^\(.*\)$/.test(s);
  s = s.replace(/[()]/g, "").replace(/\b(cr|dr)\b/gi, "").replace(/[₹,\s]/g, "").trim();
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n === 0) return null;
  return bracketed ? -Math.abs(n) : n;
}

/**
 * Pull a payment reference out of a narration line.
 *
 * A UTR is 12 digits (NEFT/RTGS) or 12 alphanumerics starting with the bank
 * code; UPI RRNs are 12 digits; IMPS is 12 digits. We take the longest run
 * that looks like one, preferring a token that follows an explicit marker
 * so "NEFT-SBIN0001234-ACME TRADERS" yields the bank ref and not the IFSC.
 */
export function extractReference(narration: string): string | null {
  if (!narration) return null;
  const n = narration.toUpperCase();

  // Explicit markers first.
  const marked = n.match(/\b(?:UTR|RRN|REF|TXN|TRANSACTION\s*ID)[\s:\-/]*([A-Z0-9]{8,24})\b/);
  if (marked) return marked[1];

  // IFSC codes are 4 letters + 0 + 6 alphanumerics — never a UTR. Strip them
  // so they cannot win the longest-token contest below.
  const withoutIfsc = n.replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g, " ");

  const candidates = withoutIfsc.match(/\b[A-Z0-9]{10,24}\b/g) ?? [];
  const numericish = candidates.filter((c) => /\d/.test(c) && !/^[A-Z]+$/.test(c));
  if (!numericish.length) return null;

  // Prefer a pure 12-digit run (the canonical NEFT/IMPS/UPI shape).
  const twelve = numericish.find((c) => /^\d{12}$/.test(c));
  return twelve ?? numericish.sort((a, b) => b.length - a.length)[0];
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/**
 * A small RFC4180-ish splitter. Bank CSVs quote narrations containing commas
 * ("NEFT CR-HDFC0001-ACME TRADERS, DELHI"), so a naive split corrupts every
 * such row — and those are exactly the rows carrying the customer's name.
 */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
      continue;
    }
    if (c === '"') { inQuotes = true; continue; }
    if (c === ",") { row.push(field); field = ""; continue; }
    if (c === "\r") continue;
    if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; continue; }
    field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

export function parseStatementRows(rows: string[][]): ParsedStatement {
  const headerIdx = findHeaderRow(rows);
  if (headerIdx === -1) {
    throw new Error(
      "Could not find a header row with a date and an amount column. " +
        "Export the statement as CSV or Excel from netbanking rather than PDF, and keep the bank's own column headings."
    );
  }

  const header = rows[headerIdx];
  const dateIdx = pickColumn(header, DATE_HINTS);
  const debitIdx = pickColumn(header, DEBIT_HINTS);
  // Exclude the debit column from credit detection: "Withdrawal Amt." and
  // "Deposit Amt." both contain "amt", and on a bank where the debit column
  // comes first a bare hint would otherwise claim it.
  const creditIdx = pickColumn(header, CREDIT_HINTS, debitIdx >= 0 ? [debitIdx] : []);
  const narrIdx = pickColumn(header, NARRATION_HINTS, [dateIdx, creditIdx, debitIdx].filter((i) => i >= 0));

  if (dateIdx === -1 || creditIdx === -1) {
    throw new Error(
      `Found a header row but not the columns needed. Looked for a date column and a credit/deposit column in: ${header
        .filter((h) => h.trim())
        .join(", ")}`
    );
  }

  const transactions: BankTxn[] = [];
  const skipped: ParsedStatement["skipped"] = [];
  let debitsIgnored = 0;

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const rawDate = (r[dateIdx] ?? "").trim();
    const rawCredit = (r[creditIdx] ?? "").trim();
    const rawDebit = debitIdx >= 0 ? (r[debitIdx] ?? "").trim() : "";
    const narration = (narrIdx >= 0 ? r[narrIdx] ?? "" : "").trim();

    const credit = parseAmount(rawCredit);
    const debit = parseAmount(rawDebit);

    // A single signed column (Kotak): positive is a credit, negative a debit.
    const amount = credit !== null ? credit : debitIdx === creditIdx && debit !== null ? debit : null;

    if (amount === null || amount < 0) {
      if (debit !== null || (amount !== null && amount < 0)) debitsIgnored += 1;
      continue;
    }

    // Closing-balance and total rows have an amount but no usable date.
    const date = parseBankDate(rawDate);
    if (!date) {
      skipped.push({ row: i + 1, reason: `Could not read the date "${rawDate}"`, raw: r.join(" | ").slice(0, 160) });
      continue;
    }

    transactions.push({ row: i + 1, date, narration, amount, reference: extractReference(narration) });
  }

  return {
    transactions,
    skipped,
    debitsIgnored,
    detectedColumns: {
      date: header[dateIdx]?.trim() || `column ${dateIdx + 1}`,
      narration: narrIdx >= 0 ? header[narrIdx]?.trim() || `column ${narrIdx + 1}` : "(none found)",
      credit: header[creditIdx]?.trim() || `column ${creditIdx + 1}`,
    },
  };
}

export function parseCsvStatement(text: string): ParsedStatement {
  return parseStatementRows(parseCsvRows(text));
}
