"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, X, Bookmark, Trash2, ChevronDown, Lock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/api-client";
import {
  OPERATORS_BY_TYPE,
  VALUELESS_OPS,
  describeRule,
  type FilterRule,
  type FilterableField,
  type Operator,
} from "@/lib/filters";

type SavedView = {
  id: string;
  name: string;
  shared: boolean;
  mine: boolean;
  filters: FilterRule[];
};

export function FilterBar({
  entity,
  fields,
  rules,
  onChange,
  resultCount,
  totalCount,
  canSave,
}: {
  entity: "CUSTOMER" | "INVOICE";
  fields: FilterableField[];
  rules: FilterRule[];
  onChange: (rules: FilterRule[]) => void;
  resultCount: number;
  totalCount: number;
  canSave: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [views, setViews] = useState<SavedView[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveShared, setSaveShared] = useState(false);
  const [showSave, setShowSave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<string | null>(null);

  const loadViews = useCallback(() => {
    api
      .get<SavedView[]>(`/api/saved-views?entity=${entity}`)
      .then(setViews)
      .catch(() => setViews([]));
  }, [entity]);
  useEffect(loadViews, [loadViews]);

  function setRule(i: number, patch: Partial<FilterRule>) {
    const next = rules.map((r, idx) => (idx === i ? { ...r, ...patch } : r));
    onChange(next);
    setActiveView(null);
  }

  function addRule() {
    const first = fields[0];
    if (!first) return;
    onChange([...rules, { field: first.id, op: OPERATORS_BY_TYPE[first.type][0].value, value: "" }]);
    setActiveView(null);
    setOpen(true);
  }

  function removeRule(i: number) {
    onChange(rules.filter((_, idx) => idx !== i));
    setActiveView(null);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await api.post("/api/saved-views", {
        entity,
        name: saveName,
        shared: saveShared,
        // Half-built rules would reload as a view that filters on nothing,
        // so only the usable ones are stored.
        filters: rules.filter((r) => r.field && (VALUELESS_OPS.includes(r.op) || r.value !== "")),
      });
      setShowSave(false);
      setSaveName("");
      loadViews();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save that view.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteView(v: SavedView) {
    setError(null);
    try {
      await api.delete(`/api/saved-views/${v.id}`);
      if (activeView === v.id) setActiveView(null);
      loadViews();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete that view.");
    }
  }

  const activeRules = rules.filter((r) => r.field && (VALUELESS_OPS.includes(r.op) || r.value !== ""));
  const filtering = activeRules.length > 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => setOpen((o) => !o)}>
          Filters{filtering ? ` (${activeRules.length})` : ""}
          <ChevronDown className={`ml-1 h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
        </Button>

        {views.length > 0 && (
          <select
            value={activeView ?? ""}
            onChange={(e) => {
              const v = views.find((x) => x.id === e.target.value);
              setActiveView(v?.id ?? null);
              onChange(v ? v.filters : []);
              if (v) setOpen(true);
            }}
            aria-label="Saved views"
            className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-ink"
          >
            <option value="">All records</option>
            {views.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}{v.shared ? " (team)" : ""}
              </option>
            ))}
          </select>
        )}

        {filtering && (
          <>
            <span className="text-xs text-ink-soft">
              {resultCount} of {totalCount}
            </span>
            <button onClick={() => { onChange([]); setActiveView(null); }} className="text-xs text-blue hover:underline">
              Clear
            </button>
            {canSave && (
              <button onClick={() => setShowSave((s) => !s)} className="inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline">
                <Bookmark className="h-3 w-3" /> Save as view
              </button>
            )}
          </>
        )}

        {activeView && views.find((v) => v.id === activeView) && (
          <button
            onClick={() => {
              const v = views.find((x) => x.id === activeView);
              if (v) deleteView(v);
            }}
            className="inline-flex items-center gap-1 text-xs text-ink-soft hover:text-error"
          >
            <Trash2 className="h-3 w-3" /> Delete view
          </button>
        )}
      </div>

      {error && <p className="text-xs text-error">{error}</p>}

      {showSave && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-bg p-3">
          <input
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="Name this view"
            aria-label="View name"
            className="w-56 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-ink outline-none focus:border-blue"
          />
          <label className="flex items-center gap-1.5 text-xs text-ink">
            <input type="checkbox" checked={saveShared} onChange={(e) => setSaveShared(e.target.checked)} className="h-3.5 w-3.5 accent-blue" />
            Share with the team
          </label>
          <Button onClick={save} disabled={saving || !saveName.trim()}>{saving ? "Saving…" : "Save"}</Button>
          <Button variant="outline" onClick={() => setShowSave(false)}>Cancel</Button>
          <span className="text-xs text-ink-soft">Saving under an existing name replaces that view.</span>
        </div>
      )}

      {open && (
        <div className="space-y-2 rounded-lg border border-border bg-bg p-3">
          {rules.length === 0 && (
            <p className="text-xs text-ink-soft">No filters yet. Add one to narrow the list.</p>
          )}
          {rules.map((rule, i) => {
            const f = fields.find((x) => x.id === rule.field);
            const ops = f ? OPERATORS_BY_TYPE[f.type] : [];
            const needsValue = !VALUELESS_OPS.includes(rule.op);
            return (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <select
                  value={rule.field}
                  aria-label="Field"
                  onChange={(e) => {
                    const nf = fields.find((x) => x.id === e.target.value);
                    setRule(i, {
                      field: e.target.value,
                      // The old operator may not exist for the new type, so
                      // reset to that type's first one instead of leaving an
                      // operator the field cannot use.
                      op: nf ? OPERATORS_BY_TYPE[nf.type][0].value : "is",
                      value: "",
                    });
                  }}
                  className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-ink"
                >
                  {fields.map((x) => (
                    <option key={x.id} value={x.id}>{x.label}</option>
                  ))}
                </select>

                <select
                  value={rule.op}
                  aria-label="Condition"
                  onChange={(e) => setRule(i, { op: e.target.value as Operator })}
                  className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-ink"
                >
                  {ops.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>

                {needsValue && f && (
                  f.type === "SELECT" && f.options?.length ? (
                    <select
                      value={rule.value}
                      aria-label="Value"
                      onChange={(e) => setRule(i, { value: e.target.value })}
                      className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-ink"
                    >
                      <option value="">— pick —</option>
                      {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : f.type === "BOOLEAN" ? (
                    <select
                      value={rule.value}
                      aria-label="Value"
                      onChange={(e) => setRule(i, { value: e.target.value })}
                      className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-ink"
                    >
                      <option value="">— pick —</option>
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </select>
                  ) : (
                    <input
                      type={f.type === "DATE" ? "date" : f.type === "NUMBER" ? "number" : "text"}
                      value={rule.value}
                      aria-label="Value"
                      onChange={(e) => setRule(i, { value: e.target.value })}
                      className="w-44 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-blue"
                    />
                  )
                )}

                <button onClick={() => removeRule(i)} aria-label="Remove filter" className="text-ink-soft hover:text-error">
                  <X className="h-4 w-4" />
                </button>
              </div>
            );
          })}

          <div className="flex items-center gap-3 pt-1">
            <button onClick={addRule} className="inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline">
              <Plus className="h-3 w-3" /> Add filter
            </button>
            {!canSave && filtering && (
              <span className="inline-flex items-center gap-1 text-xs text-ink-soft">
                <Lock className="h-3 w-3" /> Saving views needs Growth or above
              </span>
            )}
          </div>

          {filtering && (
            <p className="pt-1 text-xs text-ink-soft">
              Showing records where {activeRules.map((r) => describeRule(fields, r)).join(", and ")}.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
