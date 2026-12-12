"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Loader2, Archive, RotateCcw, Trash2, GripVertical, Lock } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { api, ApiError } from "@/lib/api-client";
import { CUSTOM_FIELD_TYPES, type CustomFieldType } from "@/lib/custom-fields-shared";
import { useSession } from "@/components/dashboard/SessionContext";

const CAN_MANAGE = ["OWNER", "ADMIN"];

type Entity = "CUSTOMER" | "INVOICE";

type FieldDef = {
  id: string;
  entity: Entity;
  key: string;
  label: string;
  type: CustomFieldType;
  options: string[];
  helpText: string | null;
  required: boolean;
  sortOrder: number;
  archivedAt?: string | null;
};

const ENTITY_LABEL: Record<Entity, string> = { CUSTOMER: "Customers", INVOICE: "Invoices" };

export default function CustomFieldsPage() {
  const session = useSession();
  const canManageRole = CAN_MANAGE.includes(session.role);

  const [fields, setFields] = useState<Record<Entity, FieldDef[]>>({ CUSTOMER: [], INVOICE: [] });
  const [planAllows, setPlanAllows] = useState(true);
  const [loading, setLoading] = useState(true);
  const [addFor, setAddFor] = useState<Entity | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .get<{ fields: Record<Entity, FieldDef[]>; canManage: boolean }>("/api/custom-fields?includeArchived=1")
      .then((r) => {
        setFields(r.fields);
        setPlanAllows(r.canManage);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Could not load fields."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const canEdit = planAllows && canManageRole;

  async function patch(id: string, body: Record<string, unknown>) {
    setError(null);
    try {
      await api.patch(`/api/custom-fields/${id}`, body);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save that change.");
    }
  }

  async function remove(f: FieldDef) {
    setError(null);
    try {
      await api.delete(`/api/custom-fields/${f.id}`);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not delete that field.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/settings" className="inline-flex items-center gap-1 text-sm text-blue hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to Settings
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-ink">Custom fields</h1>
        <p className="max-w-2xl text-sm text-ink-soft">
          Track whatever your business needs beyond the built-in columns — a route, a sales rep, a dealer
          category. Custom fields show up on the customer and invoice forms, in filters and saved views, and as
          mappable columns when you import a spreadsheet.
        </p>
      </div>

      {!planAllows && (
        <Card>
          <CardBody className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-2">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-ink-soft" />
              <div>
                <p className="text-sm font-medium text-ink">Custom fields are on Growth and above</p>
                <p className="text-xs text-ink-soft">
                  Any fields already set up stay visible and keep their data — you just can&rsquo;t add or change
                  them on this plan.
                </p>
              </div>
            </div>
            <Button href="/dashboard/billing">See plans</Button>
          </CardBody>
        </Card>
      )}

      {error && (
        <Card><CardBody className="text-sm text-error">{error}</CardBody></Card>
      )}

      {loading ? (
        <Card><CardBody className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-ink-soft" /></CardBody></Card>
      ) : (
        (["CUSTOMER", "INVOICE"] as Entity[]).map((entity) => {
          const list = fields[entity] ?? [];
          const active = list.filter((f) => !f.archivedAt);
          const archived = list.filter((f) => f.archivedAt);
          return (
            <Card key={entity}>
              <CardHeader className="flex items-center justify-between">
                <div>
                  <h2 className="font-semibold text-ink">{ENTITY_LABEL[entity]}</h2>
                  <p className="text-xs text-ink-soft">
                    {active.length === 0 ? "No custom fields yet." : `${active.length} field${active.length === 1 ? "" : "s"}`}
                  </p>
                </div>
                {canEdit && (
                  <Button variant="outline" onClick={() => setAddFor(entity)}>
                    <Plus className="mr-1 h-4 w-4" /> Add field
                  </Button>
                )}
              </CardHeader>
              <CardBody className="p-0">
                {active.length === 0 && archived.length === 0 && (
                  <p className="px-4 py-6 text-sm text-ink-soft">
                    Nothing here yet. Add a field and it appears on every {entity === "CUSTOMER" ? "customer" : "invoice"} form.
                  </p>
                )}
                <div className="divide-y divide-border">
                  {active.map((f, i) => (
                    <FieldRow
                      key={f.id}
                      field={f}
                      canEdit={canEdit}
                      isFirst={i === 0}
                      isLast={i === active.length - 1}
                      onMove={(dir) => {
                        const swap = active[i + dir];
                        if (!swap) return;
                        patch(f.id, { sortOrder: swap.sortOrder });
                        patch(swap.id, { sortOrder: f.sortOrder });
                      }}
                      onArchive={() => patch(f.id, { archived: true })}
                      onDelete={() => remove(f)}
                      onSave={(body) => patch(f.id, body)}
                    />
                  ))}
                </div>
                {archived.length > 0 && (
                  <div className="border-t border-border bg-bg/50 px-4 py-3">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Archived</p>
                    <div className="space-y-2">
                      {archived.map((f) => (
                        <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                          <span className="text-ink-soft">
                            {f.label} <span className="text-xs">({f.type.toLowerCase()})</span> — hidden from forms, data kept
                          </span>
                          {canEdit && (
                            <button
                              onClick={() => patch(f.id, { archived: false })}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline"
                            >
                              <RotateCcw className="h-3 w-3" /> Restore
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardBody>
            </Card>
          );
        })
      )}

      {addFor && (
        <AddFieldModal
          entity={addFor}
          onClose={() => setAddFor(null)}
          onCreated={() => { setAddFor(null); load(); }}
        />
      )}
    </div>
  );
}

function FieldRow({
  field, canEdit, isFirst, isLast, onMove, onArchive, onDelete, onSave,
}: {
  field: FieldDef;
  canEdit: boolean;
  isFirst: boolean;
  isLast: boolean;
  onMove: (dir: -1 | 1) => void;
  onArchive: () => void;
  onDelete: () => void;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(field.label);
  const [helpText, setHelpText] = useState(field.helpText ?? "");
  const [required, setRequired] = useState(field.required);
  const [optionsText, setOptionsText] = useState(field.options.join("\n"));

  const typeLabel = CUSTOM_FIELD_TYPES.find((t) => t.value === field.type)?.label ?? field.type;

  if (editing) {
    return (
      <div className="space-y-3 bg-bg/40 px-4 py-4">
        <label className="block text-sm">
          <span className="font-medium text-ink">Name</span>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">Help text</span>
          <input
            value={helpText}
            onChange={(e) => setHelpText(e.target.value)}
            placeholder="Shown under the field on the form"
            className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        {field.type === "SELECT" && (
          <label className="block text-sm">
            <span className="font-medium text-ink">Options</span>
            <span className="block text-xs text-ink-soft">One per line. An option that records already use cannot be removed.</span>
            <textarea
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
              rows={4}
              className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
        )}
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} className="h-4 w-4 accent-blue" />
          Required when creating
        </label>
        <p className="text-xs text-ink-soft">
          Type is <span className="font-medium">{typeLabel}</span> and cannot be changed — it would reinterpret
          the values already stored. Archive this field and add a new one instead.
        </p>
        <div className="flex gap-2">
          <Button
            onClick={() => {
              onSave({
                label,
                helpText,
                required,
                ...(field.type === "SELECT"
                  ? { options: optionsText.split("\n").map((o) => o.trim()).filter(Boolean) }
                  : {}),
              });
              setEditing(false);
            }}
          >
            Save
          </Button>
          <Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-1 items-start gap-2">
        {canEdit && (
          <div className="flex flex-col pt-0.5 text-ink-soft">
            <button onClick={() => onMove(-1)} disabled={isFirst} className="disabled:opacity-25" aria-label={`Move ${field.label} up`}>
              <GripVertical className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-ink">{field.label}</span>
            <Badge tone="neutral">{typeLabel}</Badge>
            {field.required && <Badge tone="warning">Required</Badge>}
          </div>
          <p className="text-xs text-ink-soft">
            Key <span className="font-mono">{field.key}</span>
            {field.type === "SELECT" && field.options.length > 0 && ` · ${field.options.join(", ")}`}
            {field.helpText && ` · ${field.helpText}`}
          </p>
        </div>
      </div>
      {canEdit && (
        <div className="flex shrink-0 items-center gap-2">
          {!isLast && (
            <button onClick={() => onMove(1)} className="text-xs text-blue hover:underline" aria-label={`Move ${field.label} down`}>
              Down
            </button>
          )}
          <button onClick={() => setEditing(true)} className="text-xs font-semibold text-blue hover:underline">Edit</button>
          <button onClick={onArchive} className="inline-flex items-center gap-1 text-xs text-ink-soft hover:text-ink">
            <Archive className="h-3 w-3" /> Archive
          </button>
          <button onClick={onDelete} className="inline-flex items-center gap-1 text-xs text-ink-soft hover:text-error" title="Only works while the field holds no data">
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );
}

function AddFieldModal({ entity, onClose, onCreated }: { entity: Entity; onClose: () => void; onCreated: () => void }) {
  const [label, setLabel] = useState("");
  const [type, setType] = useState<CustomFieldType>("TEXT");
  const [optionsText, setOptionsText] = useState("");
  const [helpText, setHelpText] = useState("");
  const [required, setRequired] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      await api.post("/api/custom-fields", {
        entity,
        label,
        type,
        helpText,
        required,
        options: type === "SELECT" ? optionsText.split("\n").map((o) => o.trim()).filter(Boolean) : undefined,
      });
      onCreated();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fields ?? {});
      } else setError("Could not create that field.");
    } finally {
      setSaving(false);
    }
  }

  const typeHint = CUSTOM_FIELD_TYPES.find((t) => t.value === type)?.hint;

  return (
    <Modal open onClose={onClose} title={`New field on ${ENTITY_LABEL[entity].toLowerCase()}`}>
      <form onSubmit={submit} className="space-y-4">
        {error && <p className="rounded-lg border border-error/30 bg-red-50 px-3 py-2 text-sm text-error">{error}</p>}

        <label className="block text-sm">
          <span className="font-medium text-ink">Name</span>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Sales route, Dealer category, PO number"
            autoFocus
            className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
          {fieldErrors.label && <span className="text-xs text-error">{fieldErrors.label}</span>}
        </label>

        <label className="block text-sm">
          <span className="font-medium text-ink">Type</span>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as CustomFieldType)}
            className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
          >
            {CUSTOM_FIELD_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
          {typeHint && <span className="mt-1 block text-xs text-ink-soft">{typeHint}</span>}
          <span className="mt-1 block text-xs text-ink-soft">
            The type is permanent once the field holds data, so pick it now.
          </span>
        </label>

        {type === "SELECT" && (
          <label className="block text-sm">
            <span className="font-medium text-ink">Options</span>
            <span className="block text-xs text-ink-soft">One per line.</span>
            <textarea
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
              rows={4}
              placeholder={"North\nSouth\nEast\nWest"}
              className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
            {fieldErrors.options && <span className="text-xs text-error">{fieldErrors.options}</span>}
          </label>
        )}

        <label className="block text-sm">
          <span className="font-medium text-ink">Help text</span>
          <input
            value={helpText}
            onChange={(e) => setHelpText(e.target.value)}
            placeholder="Optional — shown under the field"
            className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>

        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} className="h-4 w-4 accent-blue" />
          Required when creating a new {entity === "CUSTOMER" ? "customer" : "invoice"}
        </label>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving || !label.trim()}>
            {saving ? "Creating…" : "Create field"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
