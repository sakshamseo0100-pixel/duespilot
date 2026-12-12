// Filter rules shared by the filter bar and the saved views that store them.
//
// Filtering runs in the browser against the rows already loaded, which is
// what the customers and invoices lists already do for search and status.
// That keeps a saved view working without a bespoke SQL builder per field
// type, and it means a view saved today still applies cleanly after a new
// field is added tomorrow.

import type { CustomFieldDef, CustomFieldType } from "@/lib/custom-fields-shared";

export type Operator =
  | "is"
  | "is_not"
  | "contains"
  | "gt"
  | "lt"
  | "before"
  | "after"
  | "is_set"
  | "is_empty";

export type FilterRule = {
  /** "field:<key>" for a custom field, otherwise a built-in column name. */
  field: string;
  op: Operator;
  value: string;
};

export type FilterableField = {
  id: string;
  label: string;
  type: CustomFieldType;
  options?: string[];
  /** Pull the comparable value out of a row. */
  get: (row: Record<string, unknown>) => unknown;
};

export const OPERATORS_BY_TYPE: Record<CustomFieldType, { value: Operator; label: string }[]> = {
  TEXT: [
    { value: "contains", label: "contains" },
    { value: "is", label: "is" },
    { value: "is_not", label: "is not" },
    { value: "is_set", label: "is filled in" },
    { value: "is_empty", label: "is empty" },
  ],
  NUMBER: [
    { value: "is", label: "equals" },
    { value: "gt", label: "greater than" },
    { value: "lt", label: "less than" },
    { value: "is_set", label: "is filled in" },
    { value: "is_empty", label: "is empty" },
  ],
  DATE: [
    { value: "is", label: "on" },
    { value: "after", label: "after" },
    { value: "before", label: "before" },
    { value: "is_set", label: "is filled in" },
    { value: "is_empty", label: "is empty" },
  ],
  SELECT: [
    { value: "is", label: "is" },
    { value: "is_not", label: "is not" },
    { value: "is_set", label: "is filled in" },
    { value: "is_empty", label: "is empty" },
  ],
  BOOLEAN: [
    { value: "is", label: "is" },
  ],
};

/** Operators that compare against nothing, so the value input is hidden. */
export const VALUELESS_OPS: Operator[] = ["is_set", "is_empty"];

function asNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function asDate(v: unknown): number | null {
  if (!v) return null;
  const t = new Date(String(v)).getTime();
  return Number.isNaN(t) ? null : t;
}

export function applyRule(field: FilterableField, rule: FilterRule, row: Record<string, unknown>): boolean {
  const raw = field.get(row);
  const empty = raw === null || raw === undefined || String(raw).trim() === "";

  if (rule.op === "is_set") return !empty;
  if (rule.op === "is_empty") return empty;

  // A rule with nothing typed in it yet should not hide everything while
  // the user is still building it.
  if (rule.value === "" || rule.value === undefined) return true;

  // An empty cell cannot satisfy a comparison. "is not" is the exception:
  // a customer with no region genuinely is not in the North.
  if (empty) return rule.op === "is_not";

  switch (field.type) {
    case "NUMBER": {
      const a = asNumber(raw);
      const b = asNumber(rule.value);
      if (a === null || b === null) return false;
      if (rule.op === "gt") return a > b;
      if (rule.op === "lt") return a < b;
      return a === b;
    }
    case "DATE": {
      const a = asDate(raw);
      const b = asDate(rule.value);
      if (a === null || b === null) return false;
      if (rule.op === "after") return a > b;
      if (rule.op === "before") return a < b;
      return a === b;
    }
    case "BOOLEAN":
      return String(raw) === rule.value;
    case "SELECT": {
      const a = String(raw).toLowerCase();
      const b = rule.value.toLowerCase();
      return rule.op === "is_not" ? a !== b : a === b;
    }
    default: {
      const a = String(raw).toLowerCase();
      const b = rule.value.toLowerCase();
      if (rule.op === "contains") return a.includes(b);
      if (rule.op === "is_not") return a !== b;
      return a === b;
    }
  }
}

/** All rules must pass. Unknown fields are ignored, not treated as failures. */
export function applyRules<T extends Record<string, unknown>>(
  rows: T[],
  rules: FilterRule[],
  fields: FilterableField[]
): T[] {
  const active = rules.filter((r) => r.field);
  if (!active.length) return rows;
  const byId = new Map(fields.map((f) => [f.id, f]));

  return rows.filter((row) =>
    active.every((rule) => {
      const f = byId.get(rule.field);
      // A saved view can outlive the field it filters on — someone archived
      // it, or the plan lapsed. Dropping the rule shows more rows than
      // intended, which is safer than showing an empty list with no
      // explanation of why.
      if (!f) return true;
      return applyRule(f, rule, row);
    })
  );
}

/** Built-in columns plus this org's custom fields, in one list. */
export function buildFilterableFields(
  builtIn: FilterableField[],
  defs: CustomFieldDef[]
): FilterableField[] {
  return [
    ...builtIn,
    ...defs.map((d) => ({
      id: `field:${d.key}`,
      label: d.label,
      type: d.type,
      options: d.options,
      get: (row: Record<string, unknown>) =>
        (row.customFields as Record<string, unknown> | undefined)?.[d.key] ?? null,
    })),
  ];
}

export function describeRule(fields: FilterableField[], rule: FilterRule): string {
  const f = fields.find((x) => x.id === rule.field);
  if (!f) return "(removed field)";
  const op = OPERATORS_BY_TYPE[f.type].find((o) => o.value === rule.op)?.label ?? rule.op;
  if (VALUELESS_OPS.includes(rule.op)) return `${f.label} ${op}`;
  const shown = f.type === "BOOLEAN" ? (rule.value === "true" ? "Yes" : "No") : rule.value;
  return `${f.label} ${op} ${shown}`;
}
