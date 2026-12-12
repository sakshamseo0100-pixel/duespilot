"use client";

import { useEffect, useState } from "react";
import type { CustomFieldDef, CustomFieldEntity } from "@/lib/custom-fields-shared";
import { api } from "@/lib/api-client";

/**
 * Loads an organization's field definitions once per mount.
 *
 * Returns an empty list on failure rather than throwing: a form whose
 * optional extra fields could not load should still let someone save a
 * customer, not block on a side feature.
 */
export function useCustomFields(entity: CustomFieldEntity) {
  const [defs, setDefs] = useState<CustomFieldDef[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .get<{ fields: CustomFieldDef[] }>(`/api/custom-fields?entity=${entity}`)
      .then((r) => { if (alive) setDefs(r.fields ?? []); })
      .catch(() => { if (alive) setDefs([]); })
      .finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, [entity]);

  return { defs, loaded };
}

export function CustomFieldInputs({
  defs,
  values,
  errors,
  onChange,
}: {
  defs: CustomFieldDef[];
  values: Record<string, string>;
  errors?: Record<string, string>;
  onChange: (key: string, value: string) => void;
}) {
  if (!defs.length) return null;

  return (
    <div className="space-y-4 border-t border-border pt-4">
      {defs.map((f) => {
        const err = errors?.[f.key];
        const v = values[f.key] ?? "";
        const base =
          "mt-1 w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue/20 " +
          (err ? "border-error focus:border-error" : "border-border focus:border-blue");

        return (
          <label key={f.key} className="block text-sm">
            <span className="font-medium text-ink">
              {f.label}
              {f.required && <span className="ml-0.5 text-error">*</span>}
            </span>

            {f.type === "SELECT" ? (
              <select value={v} onChange={(e) => onChange(f.key, e.target.value)} className={base}>
                <option value="">— none —</option>
                {f.options.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            ) : f.type === "BOOLEAN" ? (
              // A tri-state select rather than a checkbox: "not answered" and
              // "answered no" are different things, and a checkbox cannot
              // tell them apart.
              <select value={v} onChange={(e) => onChange(f.key, e.target.value)} className={base}>
                <option value="">— not set —</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            ) : (
              <input
                type={f.type === "DATE" ? "date" : f.type === "NUMBER" ? "number" : "text"}
                step={f.type === "NUMBER" ? "any" : undefined}
                value={v}
                onChange={(e) => onChange(f.key, e.target.value)}
                className={base}
              />
            )}

            {err ? (
              <span className="mt-0.5 block text-xs text-error">{err}</span>
            ) : f.helpText ? (
              <span className="mt-0.5 block text-xs text-ink-soft">{f.helpText}</span>
            ) : null}
          </label>
        );
      })}
    </div>
  );
}

/** Read-only rendering for detail pages. */
export function CustomFieldList({
  defs,
  values,
}: {
  defs: CustomFieldDef[];
  values: Record<string, string | null>;
}) {
  if (!defs.length) return null;

  return (
    <dl className="space-y-3">
      {defs.map((f) => {
        const raw = values[f.key];
        const display =
          raw === null || raw === undefined || raw === ""
            ? "—"
            : f.type === "BOOLEAN"
            ? raw === "true" ? "Yes" : "No"
            : f.type === "DATE"
            ? new Date(`${raw}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
            : raw;

        return (
          <div key={f.key}>
            <dt className="text-xs text-ink-soft">{f.label}</dt>
            <dd className="text-sm font-medium text-ink">{display}</dd>
          </div>
        );
      })}
    </dl>
  );
}
