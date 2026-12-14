// Tally (TallyPrime) and Busy are desktop accounting software — neither
// exposes a cloud API or OAuth app-registration flow a third party like
// DuesPilot could call directly. Both are reached the same, credential-free
// way: by generating a file in the format each one's own "Import Data"
// feature already understands, which the business owner downloads here and
// imports from inside their own Tally/Busy (see help.tallysolutions.com's
// XML Gateway docs, and busy.in's "Data Export/Import XML" and "Import
// Masters/Vouchers from Excel" FAQs). This module builds those two files.
//
// Tally's XML import format is real but largely undocumented and fails
// silently on malformed input, so this sticks to the well-attested shape
// (ENVELOPE/HEADER/BODY/IMPORTDATA, LEDGER masters under Sundry Debtors,
// Sales/Receipt VOUCHER with ALLLEDGERENTRIES.LIST double-entry) and the
// UI tells the owner to try it on a test/backup company first.

export type ExportCustomer = {
  id: string;
  businessName: string;
  contactPerson: string;
  phone: string;
  email: string | null;
  gstin: string | null;
  billingAddress: string | null;
  city: string | null;
};

export type ExportInvoice = {
  id: string;
  customerId: string;
  invoiceNumber: string;
  invoiceDate: Date;
  amount: number;
  status: string;
};

export type ExportPayment = {
  id: string;
  customerId: string;
  amount: number;
  paymentDate: Date;
  method: string;
  referenceNumber: string | null;
};

const SALES_LEDGER_NAME = "Sales Accounts";
const BANK_LEDGER_NAME = "Bank";

function xmlEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function tallyDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

export function buildTallyExportXml(params: {
  customers: ExportCustomer[];
  invoices: ExportInvoice[];
  payments: ExportPayment[];
}): string {
  const { customers, invoices, payments } = params;
  const customerById = new Map(customers.map((c) => [c.id, c]));

  const ledgerBlocks = customers
    .map((c) => {
      const addressLines = [c.billingAddress, c.city].filter(Boolean) as string[];
      const addressXml = addressLines.map((l) => `<ADDRESS>${xmlEscape(l)}</ADDRESS>`).join("\n");
      return [
        `<TALLYMESSAGE xmlns:UDF="TallyUDF">`,
        `<LEDGER NAME="${xmlEscape(c.businessName)}" ACTION="Create">`,
        `<PARENT>Sundry Debtors</PARENT>`,
        `<ISBILLWISEON>Yes</ISBILLWISEON>`,
        addressXml,
        c.gstin ? `<PARTYGSTIN>${xmlEscape(c.gstin)}</PARTYGSTIN>` : "",
        c.phone ? `<LEDGERMOBILE>${xmlEscape(c.phone)}</LEDGERMOBILE>` : "",
        c.email ? `<EMAIL>${xmlEscape(c.email)}</EMAIL>` : "",
        `</LEDGER>`,
        `</TALLYMESSAGE>`,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");

  // Sales: debit the customer (party), credit the generic Sales ledger.
  const salesVoucherBlocks = invoices
    .map((inv) => {
      const cust = customerById.get(inv.customerId);
      if (!cust) return "";
      return [
        `<TALLYMESSAGE xmlns:UDF="TallyUDF">`,
        `<VOUCHER VCHTYPE="Sales" ACTION="Create">`,
        `<DATE>${tallyDate(inv.invoiceDate)}</DATE>`,
        `<VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>`,
        `<VOUCHERNUMBER>${xmlEscape(inv.invoiceNumber)}</VOUCHERNUMBER>`,
        `<PARTYLEDGERNAME>${xmlEscape(cust.businessName)}</PARTYLEDGERNAME>`,
        `<NARRATION>Imported from DuesPilot - Invoice ${xmlEscape(inv.invoiceNumber)}</NARRATION>`,
        `<ALLLEDGERENTRIES.LIST>`,
        `<LEDGERNAME>${xmlEscape(cust.businessName)}</LEDGERNAME>`,
        `<ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>`,
        `<AMOUNT>${inv.amount}</AMOUNT>`,
        `</ALLLEDGERENTRIES.LIST>`,
        `<ALLLEDGERENTRIES.LIST>`,
        `<LEDGERNAME>${SALES_LEDGER_NAME}</LEDGERNAME>`,
        `<ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>`,
        `<AMOUNT>-${inv.amount}</AMOUNT>`,
        `</ALLLEDGERENTRIES.LIST>`,
        `</VOUCHER>`,
        `</TALLYMESSAGE>`,
      ].join("\n");
    })
    .join("\n");

  // Receipt: debit Bank, credit the customer (party) — reduces the balance.
  const receiptVoucherBlocks = payments
    .map((p) => {
      const cust = customerById.get(p.customerId);
      if (!cust) return "";
      const ref = p.referenceNumber ? ` (ref ${xmlEscape(p.referenceNumber)})` : "";
      return [
        `<TALLYMESSAGE xmlns:UDF="TallyUDF">`,
        `<VOUCHER VCHTYPE="Receipt" ACTION="Create">`,
        `<DATE>${tallyDate(p.paymentDate)}</DATE>`,
        `<VOUCHERTYPENAME>Receipt</VOUCHERTYPENAME>`,
        `<PARTYLEDGERNAME>${xmlEscape(cust.businessName)}</PARTYLEDGERNAME>`,
        `<NARRATION>Imported from DuesPilot - Payment via ${xmlEscape(p.method)}${ref}</NARRATION>`,
        `<ALLLEDGERENTRIES.LIST>`,
        `<LEDGERNAME>${BANK_LEDGER_NAME}</LEDGERNAME>`,
        `<ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>`,
        `<AMOUNT>${p.amount}</AMOUNT>`,
        `</ALLLEDGERENTRIES.LIST>`,
        `<ALLLEDGERENTRIES.LIST>`,
        `<LEDGERNAME>${xmlEscape(cust.businessName)}</LEDGERNAME>`,
        `<ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>`,
        `<AMOUNT>-${p.amount}</AMOUNT>`,
        `</ALLLEDGERENTRIES.LIST>`,
        `</VOUCHER>`,
        `</TALLYMESSAGE>`,
      ].join("\n");
    })
    .join("\n");

  return [
    `<ENVELOPE>`,
    `<HEADER>`,
    `<TALLYREQUEST>Import Data</TALLYREQUEST>`,
    `</HEADER>`,
    `<BODY>`,
    `<IMPORTDATA>`,
    `<REQUESTDESC>`,
    `<REPORTNAME>All Masters</REPORTNAME>`,
    `</REQUESTDESC>`,
    `<REQUESTDATA>`,
    ledgerBlocks,
    salesVoucherBlocks,
    receiptVoucherBlocks,
    `</REQUESTDATA>`,
    `</IMPORTDATA>`,
    `</BODY>`,
    `</ENVELOPE>`,
  ]
    .filter(Boolean)
    .join("\n");
}

function busyDate(d: Date): string {
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}-${mm}-${d.getUTCFullYear()}`;
}

export function buildBusyExportRows(params: {
  customers: ExportCustomer[];
  invoices: ExportInvoice[];
  payments: ExportPayment[];
}) {
  const { customers, invoices, payments } = params;
  const customerById = new Map(customers.map((c) => [c.id, c]));

  const partyMaster = customers.map((c) => ({
    "Party Name": c.businessName,
    "Contact Person": c.contactPerson,
    Mobile: c.phone,
    Email: c.email ?? "",
    GSTIN: c.gstin ?? "",
    Address: c.billingAddress ?? "",
    City: c.city ?? "",
  }));

  const saleVouchers = invoices.map((inv) => {
    const cust = customerById.get(inv.customerId);
    return {
      "Voucher No": inv.invoiceNumber,
      Date: busyDate(inv.invoiceDate),
      "Party Name": cust?.businessName ?? "",
      "Sale Ledger": SALES_LEDGER_NAME,
      Amount: inv.amount,
      Narration: `Imported from DuesPilot - Invoice ${inv.invoiceNumber}`,
    };
  });

  const receiptVouchers = payments.map((p) => {
    const cust = customerById.get(p.customerId);
    return {
      Date: busyDate(p.paymentDate),
      "Party Name": cust?.businessName ?? "",
      Amount: p.amount,
      Mode: p.method,
      "Reference No": p.referenceNumber ?? "",
      Narration: `Imported from DuesPilot - Payment via ${p.method}`,
    };
  });

  return { partyMaster, saleVouchers, receiptVouchers };
}
