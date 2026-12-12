"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Copy, Check, Trash2, RefreshCw, Loader2, Inbox, AlertTriangle, KeyRound } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { api, ApiError } from "@/lib/api-client";
import { describePaths, guessMapping, type TargetField } from "@/lib/inbound";

type Entity = "CUSTOMER" | "INVOICE";

type Endpoint = {
  id: string;
  name: string;
  token: string;
  entity: Entity;
  mapping: Record<string, string>;
  active: boolean;
  lastReceivedAt: string | null;
  receivedCount: number;
};

type Receipt = {
  id: string;
  endpointId: string;
  status: "SAMPLE" | "CREATED" | "DUPLICATE" | "REJECTED";
  message: string | null;
  payload: string;
  createdAt: string;
};

const STATUS_TONE: Record<Receipt["status"], "success" | "warning" | "error" | "neutral"> = {
  CREATED: "success",
  DUPLICATE: "neutral",
  REJECTED: "error",
  SAMPLE: "warning",
};

const STATUS_LABEL: Record<Receipt["status"], string> = {
  CREATED: "Created",
  DUPLICATE: "Already had it",
  REJECTED: "Rejected",
  SAMPLE: "Sample",
};

function CopyField({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-bg p-2.5">
      <code className="min-w-0 flex-1 break-all font-mono text-xs text-ink">{value}</code>
      <button
        type="button"
        onClick={() => navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}
        className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-blue hover:underline"
      >
        {done ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} {done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export function InboundConnections({ baseUrl }: { baseUrl: string }) {
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [targets, setTargets] = useState<Record<Entity, TargetField[]>>({ CUSTOMER: [], INVOICE: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [mapping, setMapping] = useState<Endpoint | null>(null);

  const load = useCallback(() => {
    api
      .get<{ endpoints: Endpoint[]; receipts: Receipt[]; targets: Record<Entity, TargetField[]> }>("/api/org/inbound")
      .then((r) => { setEndpoints(r.endpoints); setReceipts(r.receipts); setTargets(r.targets); })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Could not load connections."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(ep: Endpoint) {
    setError(null);
    try {
      await api.delete(`/api/org/inbound/${ep.id}`);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not delete that connection.");
    }
  }

  // The URL is the only thing protecting this endpoint, so there has to be
  // a way to replace one that has been shared, screenshotted or pasted into
  // the wrong place. Rotating switches the connection off too, because the
  // old URL stops working and whatever was posting to it needs updating.
  async function rotate(ep: Endpoint) {
    setError(null);
    try {
      await api.patch(`/api/org/inbound/${ep.id}`, { rotateToken: true });
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not replace that URL.");
    }
  }

  async function toggle(ep: Endpoint) {
    setError(null);
    try {
      await api.patch(`/api/org/inbound/${ep.id}`, { active: !ep.active });
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not change that connection.");
    }
  }

  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-ink">Receive data from another platform</h2>
          <p className="text-xs text-ink-soft">
            No code needed. Paste the URL into the other system, send one test, then point its fields at ours.
          </p>
        </div>
        <Button variant="outline" onClick={() => setAddOpen(true)}>
          <Plus className="mr-1 h-4 w-4" /> New connection
        </Button>
      </CardHeader>

      <CardBody className="space-y-4">
        {error && <p className="text-sm text-error">{error}</p>}

        {loading ? (
          <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-ink-soft" /></div>
        ) : endpoints.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
            <Inbox className="mx-auto h-6 w-6 text-ink-soft" />
            <p className="mt-2 text-sm font-medium text-ink">No connections yet</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-ink-soft">
              Works with anything that can send a webhook — HubSpot workflows, Zoho, Google Forms, your own
              software. Create a connection, paste its URL there, and send one record to see its fields.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {endpoints.map((ep) => {
              const url = `${baseUrl}/api/inbound/${ep.token}`;
              const mapped = Object.keys(ep.mapping).length;
              const mine = receipts.filter((r) => r.endpointId === ep.id);
              const samples = mine.filter((r) => r.status === "SAMPLE");
              return (
                <div key={ep.id} className="space-y-2 rounded-lg border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink">{ep.name}</span>
                      <Badge tone="neutral">Creates {ep.entity === "CUSTOMER" ? "customers" : "invoices"}</Badge>
                      <Badge tone={ep.active ? "success" : "warning"}>{ep.active ? "Live" : "Not live"}</Badge>
                    </div>
                    <div className="flex items-center gap-3">
                      <button onClick={() => setMapping(ep)} className="text-xs font-semibold text-blue hover:underline">
                        {mapped ? "Edit mapping" : "Map fields"}
                      </button>
                      <button onClick={() => toggle(ep)} className="text-xs font-semibold text-blue hover:underline">
                        {ep.active ? "Pause" : "Go live"}
                      </button>
                      <button onClick={() => remove(ep)} className="text-ink-soft hover:text-error">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <CopyField value={url} />

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="text-ink-soft">
                      Anyone with this URL can send data here — it is the only thing protecting it.
                    </span>
                    <button
                      onClick={() => {
                        if (confirm(`Replace the URL for "${ep.name}"?\n\nThe current one stops working immediately, and the connection is switched off until you paste the new URL into ${ep.name} and switch it back on.`)) {
                          rotate(ep);
                        }
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-blue hover:underline"
                    >
                      <KeyRound className="h-3 w-3" /> Replace URL
                    </button>
                  </div>

                  <p className="text-xs text-ink-soft">
                    {ep.receivedCount === 0
                      ? "Nothing received yet. Paste the URL into the other system and send one record."
                      : `${ep.receivedCount} payload${ep.receivedCount === 1 ? "" : "s"} received${ep.lastReceivedAt ? `, last ${new Date(ep.lastReceivedAt).toLocaleString("en-IN")}` : ""}.`}
                    {" "}
                    {mapped === 0 && ep.receivedCount > 0 && "Map its fields to start creating records."}
                  </p>

                  {!ep.active && samples.length > 0 && (
                    <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 p-2 text-xs text-ink">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                      {samples.length} payload{samples.length === 1 ? " was" : "s were"} received while this was
                      off. Nothing was created from {samples.length === 1 ? "it" : "them"} — map the fields and
                      switch it on, then ask the other system to resend.
                    </p>
                  )}

                  {mine.length > 0 && (
                    <details className="text-xs">
                      <summary className="cursor-pointer font-medium text-blue">Recent payloads ({mine.length})</summary>
                      <div className="mt-2 space-y-1.5">
                        {mine.slice(0, 8).map((r) => (
                          <div key={r.id} className="rounded border border-border p-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                              <span className="text-ink-soft">{new Date(r.createdAt).toLocaleString("en-IN")}</span>
                            </div>
                            {r.message && <p className="mt-1 text-ink-soft">{r.message}</p>}
                            <pre className="mt-1 max-h-28 overflow-auto rounded bg-bg p-2 font-mono text-[11px] text-ink-soft">
                              {prettify(r.payload)}
                            </pre>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardBody>

      {addOpen && <AddModal onClose={() => setAddOpen(false)} onCreated={() => { setAddOpen(false); load(); }} />}
      {mapping && (
        <MappingModal
          endpoint={mapping}
          targets={targets[mapping.entity] ?? []}
          receipts={receipts.filter((r) => r.endpointId === mapping.id)}
          onClose={() => setMapping(null)}
          onSaved={() => { setMapping(null); load(); }}
        />
      )}
    </Card>
  );
}

function prettify(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2).slice(0, 1200);
  } catch {
    return raw.slice(0, 1200);
  }
}

function AddModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [entity, setEntity] = useState<Entity>("CUSTOMER");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Modal open onClose={onClose} title="New inbound connection">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          setError(null);
          try {
            await api.post("/api/org/inbound", { name, entity });
            onCreated();
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "Could not create that connection.");
          } finally {
            setSaving(false);
          }
        }}
      >
        {error && <p className="rounded-lg border border-error/30 bg-red-50 px-3 py-2 text-sm text-error">{error}</p>}

        <label className="block text-sm">
          <span className="font-medium text-ink">Where is the data coming from?</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. HubSpot deals, Zoho invoices, website form"
            autoFocus
            className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ink">What should each payload create?</legend>
          <label className="flex items-start gap-2 text-sm">
            <input type="radio" checked={entity === "CUSTOMER"} onChange={() => setEntity("CUSTOMER")} className="mt-1 accent-blue" />
            <span>
              <span className="font-medium text-ink">A customer</span>
              <span className="block text-xs text-ink-soft">For a CRM, a lead form, or a master data sync.</span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="radio" checked={entity === "INVOICE"} onChange={() => setEntity("INVOICE")} className="mt-1 accent-blue" />
            <span>
              <span className="font-medium text-ink">An invoice</span>
              <span className="block text-xs text-ink-soft">
                For billing or accounting software. The customer must already exist here.
              </span>
            </span>
          </label>
        </fieldset>

        <p className="rounded-lg bg-bg p-3 text-xs text-ink-soft">
          You will get a URL to paste into the other system. Nothing is created until you have seen a real
          payload and mapped its fields — a test call cannot fill your account with half-formed records.
        </p>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving || !name.trim()}>{saving ? "Creating…" : "Create"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function MappingModal({
  endpoint, targets, receipts, onClose, onSaved,
}: {
  endpoint: Endpoint;
  targets: TargetField[];
  receipts: Receipt[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [map, setMap] = useState<Record<string, string>>(endpoint.mapping);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Mapping is done against a payload that actually arrived, so the options
  // are the real field names rather than something the owner has to guess.
  const latest = receipts[0];
  const paths = useMemo(() => {
    if (!latest) return [];
    try {
      return describePaths(JSON.parse(latest.payload));
    } catch {
      return [];
    }
  }, [latest]);

  const missing = targets.filter((t) => t.required && !map[t.key]).map((t) => t.label);

  async function save(activate: boolean) {
    setSaving(true);
    setError(null);
    try {
      await api.patch(`/api/org/inbound/${endpoint.id}`, { mapping: map, ...(activate ? { active: true } : {}) });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save that mapping.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Map fields — ${endpoint.name}`}>
      <div className="space-y-4">
        {error && <p className="rounded-lg border border-error/30 bg-red-50 px-3 py-2 text-sm text-error">{error}</p>}

        {!latest ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-sm text-ink-soft">
            <p className="font-medium text-ink">Nothing has arrived yet.</p>
            <p className="mt-1 text-xs">
              Paste this connection&rsquo;s URL into the other system and send one record. Once a payload
              arrives, its fields appear here and you can point them at ours.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-ink-soft">
                Mapping against the payload received {new Date(latest.createdAt).toLocaleString("en-IN")}.
              </p>
              <button
                type="button"
                onClick={() => setMap(guessMapping(endpoint.entity, paths))}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline"
              >
                <RefreshCw className="h-3 w-3" /> Guess again
              </button>
            </div>

            <div className="space-y-2">
              {targets.map((t) => {
                const chosen = map[t.key] ?? "";
                const sample = paths.find((p) => p.path === chosen)?.sample;
                return (
                  <div key={t.key} className="rounded-lg border border-border p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium text-ink">
                        {t.label}
                        {t.required && <span className="ml-0.5 text-error">*</span>}
                      </span>
                      <select
                        value={chosen}
                        onChange={(e) => setMap((m) => ({ ...m, [t.key]: e.target.value }))}
                        className="w-60 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-ink"
                      >
                        <option value="">— not mapped —</option>
                        {paths.map((p) => (
                          <option key={p.path} value={p.path}>{p.path}</option>
                        ))}
                      </select>
                    </div>
                    {sample ? (
                      <p className="mt-1 text-xs text-ink-soft">
                        Will read: <span className="font-mono text-ink">{sample || "(empty)"}</span>
                      </p>
                    ) : t.hint ? (
                      <p className="mt-1 text-xs text-ink-soft">{t.hint}</p>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {missing.length > 0 && (
              <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-ink">
                {missing.join(" and ")} {missing.length === 1 ? "is" : "are"} still unmapped. Without{" "}
                {missing.length === 1 ? "it" : "them"} every payload would be rejected, so this cannot go live yet.
              </p>
            )}
          </>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Close</Button>
          {latest && (
            <>
              <Button variant="outline" onClick={() => save(false)} disabled={saving}>Save mapping</Button>
              <Button onClick={() => save(true)} disabled={saving || missing.length > 0}>
                {saving ? "Saving…" : "Save and go live"}
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
