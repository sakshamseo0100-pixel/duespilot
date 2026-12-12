// Tally XML → DuesPilot import rows.
//
// Tally (ERP 9 / Prime) exports vouchers as XML from Display → Day Book or
// Sales Register → Export (format: XML). We read every Sales voucher and turn
// it into the same row shape the Excel/CSV importer uses, so the existing
// validation, duplicate detection, customer auto-creation and plan limits
// all apply unchanged. Receipts/payments are intentionally left out of this
// first version — record them in DuesPilot against the imported invoices.
//
// Runs in the browser (DOMParser), nothing leaves the user's machine until
// they confirm the preview.

export type TallyImportRow = {
  rowNumber: number;
  invoiceNumber: string;
  customerName: string;
  customerPhone: string;
  invoiceDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  amount: number;
  notes: string;
};

export type TallyParseResult = {
  rows: TallyImportRow[];
  vouchersSeen: number;
  salesVouchers: number;
  skipped: { voucher: string; reason: string }[];
  companyName: string | null;
};

const DEFAULT_CREDIT_DAYS = 30;

function text(el: Element | null | undefined, tag: string): string {
  if (!el) return "";
  const node = el.getElementsByTagName(tag)[0];
  return (node?.textContent ?? "").trim();
}

/** Tally dates are YYYYMMDD. */
function tallyDate(s: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(s.trim());
  if (!m) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function addDays(iso: string, days: number): string {
  // Do the arithmetic in UTC so toISOString() can't shift the date by a day
  // for users west/east of UTC (which is everyone in India).
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

/** "30 Days", "45 Days", "1 Month" → days. Anything unparseable → null. */
function creditPeriodDays(s: string): number | null {
  const m = /^(\d+)\s*(day|days|d|month|months|m)?/i.exec(s.trim());
  if (!m) return null;
  const n = Number(m[1]);
  const unit = (m[2] ?? "days").toLowerCase();
  return unit.startsWith("m") ? n * 30 : n;
}

export function parseTallyXml(xml: string): TallyParseResult {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) {
    throw new Error("This doesn't look like a valid XML file.");
  }

  const vouchers = Array.from(doc.getElementsByTagName("VOUCHER"));
  const companyName =
    text(doc.documentElement, "SVCURRENTCOMPANY") || text(doc.documentElement, "COMPANYNAME") || null;

  const result: TallyParseResult = { rows: [], vouchersSeen: vouchers.length, salesVouchers: 0, skipped: [], companyName };
  if (vouchers.length === 0) {
    throw new Error("No <VOUCHER> entries found. Export from Tally's Day Book or Sales Register in XML format.");
  }

  let rowNumber = 1;
  for (const v of vouchers) {
    const type = (v.getAttribute("VCHTYPE") || text(v, "VOUCHERTYPENAME")).trim();
    const number = text(v, "VOUCHERNUMBER");
    const label = number || `#${rowNumber}`;

    if (!/sales/i.test(type)) continue; // Receipts, Payments, Journals, Purchases… not invoices.
    if ((text(v, "ISCANCELLED") || "").toLowerCase() === "yes") {
      result.skipped.push({ voucher: label, reason: "Cancelled in Tally." });
      continue;
    }
    if ((text(v, "ISOPTIONAL") || "").toLowerCase() === "yes") {
      result.skipped.push({ voucher: label, reason: "Optional voucher in Tally." });
      continue;
    }
    result.salesVouchers += 1;

    const party = text(v, "PARTYLEDGERNAME") || text(v, "PARTYNAME");
    const invoiceDate = tallyDate(text(v, "DATE"));
    if (!party) {
      result.skipped.push({ voucher: label, reason: "No party (customer) ledger on the voucher." });
      continue;
    }
    if (!invoiceDate) {
      result.skipped.push({ voucher: label, reason: "Voucher date is missing or not YYYYMMDD." });
      continue;
    }

    // Amount: the party ledger entry. Tally stores the debit to the party as
    // a negative number on a sales voucher; take the absolute value. Both
    // ALLLEDGERENTRIES.LIST (Day Book) and LEDGERENTRIES.LIST (older exports)
    // appear in the wild.
    const entries = [
      ...Array.from(v.getElementsByTagName("ALLLEDGERENTRIES.LIST")),
      ...Array.from(v.getElementsByTagName("LEDGERENTRIES.LIST")),
    ];
    let amount = 0;
    let creditDays: number | null = null;
    for (const e of entries) {
      const isParty = (text(e, "ISPARTYLEDGER") || "").toLowerCase() === "yes";
      const ledgerName = text(e, "LEDGERNAME");
      if (!isParty && ledgerName !== party) continue;
      const amt = Number(text(e, "AMOUNT").replace(/,/g, ""));
      if (Number.isFinite(amt)) amount += Math.abs(amt);
      const bill = e.getElementsByTagName("BILLALLOCATIONS.LIST")[0];
      if (bill) {
        const cp = creditPeriodDays(text(bill, "BILLCREDITPERIOD"));
        if (cp !== null) creditDays = cp;
      }
      break;
    }
    if (!(amount > 0)) {
      // Fall back to the voucher-level total if the party line wasn't found.
      const total = Number(text(v, "AMOUNT").replace(/,/g, ""));
      if (Number.isFinite(total) && Math.abs(total) > 0) amount = Math.abs(total);
    }
    if (!(amount > 0)) {
      result.skipped.push({ voucher: label, reason: "Could not find the party amount on this voucher." });
      continue;
    }

    const dueDate = addDays(invoiceDate, creditDays ?? DEFAULT_CREDIT_DAYS);
    const narration = text(v, "NARRATION");
    const reference = text(v, "REFERENCE");

    result.rows.push({
      rowNumber: rowNumber++,
      invoiceNumber: number || reference || `TALLY-${invoiceDate.replace(/-/g, "")}-${rowNumber}`,
      customerName: party,
      customerPhone: "",
      invoiceDate,
      dueDate,
      amount,
      notes: [narration, reference && reference !== number ? `Ref: ${reference}` : ""].filter(Boolean).join(" · "),
    });
  }

  if (result.rows.length === 0 && result.salesVouchers === 0) {
    throw new Error(
      `Found ${vouchers.length} voucher(s) but none were Sales vouchers. Export the Sales Register (or Day Book with Sales included) as XML.`
    );
  }
  return result;
}
