// Custom fields: the shared rules for what a field is and what counts as a
// valid value for it.
//
// Deliberately free of database imports so client components can use the
// types, the type catalogue and the validators without dragging the
// Postgres driver into the browser bundle.
//
// Every writer goes through here — the customer and invoice APIs, the CSV
// import, the filter builder — so a value typed into a form, pasted into a
// spreadsheet column, or sent straight to the API is judged by exactly the
// same rules. Validation living in each caller is how a NUMBER field ends up
// holding "approx 5k" on one path and nothing on another.

export type CustomFieldEntity = "CUSTOMER" | "INVOICE";
export type CustomFieldType = "TEXT" | "NUMBER" | "DATE" | "SELECT" | "BOOLEAN";

export type CustomFieldDef = {
  id: string;
  entity: CustomFieldEntity;
  key: string;
  label: string;
  type: CustomFieldType;
  options: string[];
  helpText: string | null;
  required: boolean;
  sortOrder: number;
};

export const CUSTOM_FIELD_TYPES: { value: CustomFieldType; label: string; hint: string }[] = [
  { value: "TEXT", label: "Text", hint: "Anything typed — a reference, a name, a note." },
  { value: "NUMBER", label: "Number", hint: "Numeric only, so it can be compared and sorted." },
  { value: "DATE", label: "Date", hint: "A calendar date." },
  { value: "SELECT", label: "Dropdown", hint: "One of a fixed list of options you choose." },
  { value: "BOOLEAN", label: "Yes / No", hint: "A simple tick." },
];

/** How many fields one organization may define per entity. */
export const MAX_FIELDS_PER_ENTITY = 20;
export const MAX_SELECT_OPTIONS = 50;

/**
 * Turn a label into the stable key the API, imports and saved views use.
 *
 * Keys are frozen once created: the label can be renamed freely, but the key
 * must keep pointing at the same stored values, so renaming "Region" to
 * "Sales region" must not orphan the data or break a saved filter.
 */
export function slugifyKey(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

export function parseOptions(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((o): o is string => typeof o === "string") : [];
  } catch {
    return [];
  }
}

export type ValueCheck = { ok: true; value: string | null } | { ok: false; error: string };

/**
 * Validate and normalize one value for one field.
 *
 * Returns the canonical string to store, so a date typed as 05/04/2026 and
 * one picked from a date input end up identical and therefore comparable.
 * Empty is allowed unless the field is required — a blank cell in an import
 * should leave a field unset, not fail the whole row.
 */
export function checkValue(def: CustomFieldDef, raw: unknown): ValueCheck {
  const s = raw === null || raw === undefined ? "" : String(raw).trim();

  if (s === "") {
    if (def.required) return { ok: false, error: `${def.label} is required.` };
    return { ok: true, value: null };
  }

  switch (def.type) {
    case "NUMBER": {
      // Accept the ways people actually write numbers in Indian sheets:
      // "1,23,456.50", "₹1200", "1200/-".
      const cleaned = s.replace(/[₹,\s]/g, "").replace(/\/-$/, "");
      const n = Number(cleaned);
      if (!Number.isFinite(n)) return { ok: false, error: `${def.label} must be a number — got "${s}".` };
      return { ok: true, value: String(n) };
    }

    case "DATE": {
      const iso = parseFlexibleDate(s);
      if (!iso) return { ok: false, error: `${def.label} must be a date — got "${s}".` };
      return { ok: true, value: iso };
    }

    case "BOOLEAN": {
      const t = s.toLowerCase();
      if (["true", "yes", "y", "1", "haan"].includes(t)) return { ok: true, value: "true" };
      if (["false", "no", "n", "0", "nahi"].includes(t)) return { ok: true, value: "false" };
      return { ok: false, error: `${def.label} must be yes or no — got "${s}".` };
    }

    case "SELECT": {
      // Match case-insensitively but store the option exactly as defined, so
      // grouping and filtering never split on capitalisation.
      const hit = def.options.find((o) => o.toLowerCase() === s.toLowerCase());
      if (!hit) {
        return {
          ok: false,
          error: `${def.label} must be one of: ${def.options.join(", ")} — got "${s}".`,
        };
      }
      return { ok: true, value: hit };
    }

    default:
      return { ok: true, value: s.slice(0, 1000) };
  }
}

/** dd/mm/yyyy, dd-mm-yy, yyyy-mm-dd, dd-MMM-yyyy. Day always first. */
function parseFlexibleDate(s: string): string | null {
  const months: Record<string, number> = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  };

  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return build(Number(iso[3]), Number(iso[2]), Number(iso[1]));

  const named = s.match(/^(\d{1,2})[-\s/]([A-Za-z]{3,})[-\s/](\d{2,4})$/);
  if (named) {
    const m = months[named[2].slice(0, 3).toLowerCase()];
    return m ? build(Number(named[1]), m, expandYear(Number(named[3]))) : null;
  }

  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmy) return build(Number(dmy[1]), Number(dmy[2]), expandYear(Number(dmy[3])));

  return null;

  function expandYear(y: number) {
    return y >= 1000 ? y : y >= 70 ? 1900 + y : 2000 + y;
  }
  function build(d: number, m: number, y: number): string | null {
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, m - 1, d));
    // Reject 31 February rather than letting it roll into March.
    if (dt.getUTCDate() !== d || dt.getUTCMonth() !== m - 1) return null;
    return dt.toISOString().slice(0, 10);
  }
}


/** Required fields with nothing supplied — only meaningful when creating. */
export function missingRequired(
  defs: CustomFieldDef[],
  incoming: Record<string, unknown>
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const def of defs) {
    if (!def.required) continue;
    const v = incoming[def.key];
    if (v === undefined || v === null || String(v).trim() === "") {
      errors[def.key] = `${def.label} is required.`;
    }
  }
  return errors;
}

