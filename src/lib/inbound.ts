// Receiving data from other platforms.
//
// Every platform sends a different shape. HubSpot nests everything under
// `properties`, Zoho sends an array under `data`, a Google Form sends flat
// keys with spaces in them, and someone's own script sends whatever it
// pleased. Rather than writing a parser per platform, we store what actually
// arrived and let the owner point at the fields on screen — the same idea as
// the CSV column mapping, applied to JSON.

import { randomBytes } from "crypto";

export type InboundEntity = "CUSTOMER" | "INVOICE";

/** our field -> dotted path in their payload, e.g. "properties.company" */
export type InboundMapping = Record<string, string>;

export type TargetField = {
  key: string;
  label: string;
  required: boolean;
  hint?: string;
};

export const CUSTOMER_TARGETS: TargetField[] = [
  { key: "businessName", label: "Business name", required: true },
  { key: "externalId", label: "Their ID", required: false, hint: "Used so the same record is never added twice." },
  { key: "contactPerson", label: "Contact person", required: false },
  { key: "phone", label: "Phone", required: false },
  { key: "email", label: "Email", required: false },
  { key: "gstin", label: "GSTIN", required: false },
  { key: "city", label: "City", required: false },
  { key: "billingAddress", label: "Billing address", required: false },
  { key: "paymentTermsDays", label: "Payment terms (days)", required: false },
  { key: "creditLimit", label: "Credit limit", required: false },
  { key: "notes", label: "Notes", required: false },
];

export const INVOICE_TARGETS: TargetField[] = [
  { key: "invoiceNumber", label: "Invoice number", required: true, hint: "Also used so the same bill is never added twice." },
  { key: "customerExternalId", label: "Customer's ID", required: false, hint: "Their ID for the customer, if you sent one when creating it." },
  { key: "customerName", label: "Customer name", required: false, hint: "Used to find the customer when no ID is sent." },
  { key: "amount", label: "Amount", required: true },
  { key: "invoiceDate", label: "Invoice date", required: false },
  { key: "dueDate", label: "Due date", required: true },
  { key: "notes", label: "Notes", required: false },
];

export function targetsFor(entity: InboundEntity): TargetField[] {
  return entity === "CUSTOMER" ? CUSTOMER_TARGETS : INVOICE_TARGETS;
}

export function generateInboundToken(): string {
  return randomBytes(18).toString("base64url");
}

/**
 * Read a dotted path out of a payload.
 *
 * Supports array indexes (`data.0.name`) because several platforms wrap a
 * single record in an array, and bare keys containing dots or spaces as a
 * fallback, because form builders produce keys like "Company Name".
 */
export function readPath(payload: unknown, path: string): unknown {
  if (!path) return undefined;

  // A key that matches literally wins: "user.name" as an actual key beats
  // interpreting it as nested, since that is what the owner clicked on.
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const direct = (payload as Record<string, unknown>)[path];
    if (direct !== undefined) return direct;
  }

  let node: unknown = payload;
  for (const part of path.split(".")) {
    if (node === null || node === undefined) return undefined;
    if (Array.isArray(node)) {
      const idx = Number(part);
      if (!Number.isInteger(idx)) return undefined;
      node = node[idx];
    } else if (typeof node === "object") {
      node = (node as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return node;
}

/**
 * Every leaf path in a payload, so the mapping screen can offer them as a
 * list instead of asking the owner to type a path they have to guess.
 *
 * Arrays are walked only at index 0: a platform sending 50 line items would
 * otherwise produce hundreds of near-identical options, and the first one
 * is enough to show the shape.
 */
export function describePaths(
  payload: unknown,
  prefix = "",
  depth = 0,
  out: { path: string; sample: string }[] = []
): { path: string; sample: string }[] {
  if (depth > 6 || out.length > 300) return out;

  if (Array.isArray(payload)) {
    if (payload.length) describePaths(payload[0], prefix ? `${prefix}.0` : "0", depth + 1, out);
    return out;
  }

  if (payload && typeof payload === "object") {
    for (const [k, v] of Object.entries(payload as Record<string, unknown>)) {
      describePaths(v, prefix ? `${prefix}.${k}` : k, depth + 1, out);
    }
    return out;
  }

  if (prefix) {
    const s = payload === null || payload === undefined ? "" : String(payload);
    out.push({ path: prefix, sample: s.length > 60 ? `${s.slice(0, 60)}…` : s });
  }
  return out;
}

/**
 * Guess a mapping from the paths present, so a first-time setup starts
 * mostly filled in rather than empty. Matching is on the last path segment,
 * because `properties.company_name` and `company_name` mean the same thing.
 */
const SYNONYMS: Record<string, string[]> = {
  businessName: ["businessname", "companyname", "company", "name", "accountname", "customername", "partyname", "firm"],
  externalId: ["externalid", "id", "recordid", "customerid", "contactid", "objectid", "code"],
  contactPerson: ["contactperson", "contactname", "firstname", "fullname", "person", "owner"],
  phone: ["phone", "mobile", "phonenumber", "mobilenumber", "contactnumber", "whatsapp"],
  email: ["email", "emailaddress", "mail", "workemail"],
  gstin: ["gstin", "gst", "gstno", "gstnumber", "taxid"],
  city: ["city", "town", "location"],
  billingAddress: ["billingaddress", "address", "addressline1", "street"],
  paymentTermsDays: ["paymentterms", "paymenttermsdays", "creditdays", "terms"],
  creditLimit: ["creditlimit", "limit"],
  notes: ["notes", "note", "remarks", "description", "comment", "message"],
  invoiceNumber: ["invoicenumber", "invoiceno", "invoice", "billnumber", "billno", "voucherno", "number", "docno"],
  customerExternalId: ["customerid", "customerexternalid", "partyid", "accountid", "ledgerid"],
  customerName: ["customername", "partyname", "ledgername", "account", "company", "buyer"],
  amount: ["amount", "total", "grandtotal", "invoiceamount", "value", "netamount", "billamount"],
  invoiceDate: ["invoicedate", "date", "billdate", "voucherdate", "issuedate"],
  dueDate: ["duedate", "paymentduedate", "duedt", "maturitydate"],
};

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function guessMapping(entity: InboundEntity, paths: { path: string }[]): InboundMapping {
  // Every target/path pair is scored first and the strongest assigned first,
  // rather than filling targets in order. Order-based assignment lets a
  // loose match steal a path from an exact one: "Due_Date" contains "date",
  // so invoiceDate would claim it and leave the required dueDate empty.
  const scored: { target: string; path: string; score: number }[] = [];

  for (const target of targetsFor(entity)) {
    const wants = SYNONYMS[target.key] ?? [normalize(target.key)];
    for (const { path } of paths) {
      const leaf = normalize(path.split(".").pop() ?? "");
      if (!leaf) continue;
      let best = 0;
      for (const w of wants) {
        // An exact match on the last segment beats any partial one, however
        // long, so "company_name" does not lose to a stray "name".
        const score = leaf === w ? w.length + 100 : leaf.includes(w) ? w.length : 0;
        if (score > best) best = score;
      }
      if (best > 0) scored.push({ target: target.key, path, score: best });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const mapping: InboundMapping = {};
  const usedPaths = new Set<string>();
  for (const s of scored) {
    if (mapping[s.target] || usedPaths.has(s.path)) continue;
    mapping[s.target] = s.path;
    usedPaths.add(s.path);
  }
  return mapping;
}

/** Pull the mapped values out of one payload as plain strings. */
export function extractValues(payload: unknown, mapping: InboundMapping): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [field, path] of Object.entries(mapping)) {
    if (!path) continue;
    const v = readPath(payload, path);
    if (v === null || v === undefined) continue;
    // Objects and arrays cannot be a field value; skipping is better than
    // writing "[object Object]" into someone's customer name.
    if (typeof v === "object") continue;
    const s = String(v).trim();
    if (s !== "") out[field] = s;
  }
  return out;
}

export function missingRequiredTargets(entity: InboundEntity, mapping: InboundMapping): string[] {
  return targetsFor(entity)
    .filter((t) => t.required && !mapping[t.key])
    .map((t) => t.label);
}
