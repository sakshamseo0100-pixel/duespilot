"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Plug, Check, Copy, ArrowRight, Loader2, ExternalLink, AlertTriangle,
} from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { api, ApiError } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";
import { INTEGRATIONS, CATEGORIES, type Integration } from "@/lib/integrations-catalog";
import { describePaths, guessMapping, type TargetField } from "@/lib/inbound";

const CAN_MANAGE = ["OWNER", "ADMIN"];

type Endpoint = {
  id: string;
  name: string;
  token: string;
  entity: "CUSTOMER" | "INVOICE";
  mapping: Record<string, string>;
  active: boolean;
  receivedCount: number;
  lastReceivedAt: string | null;
};

type Receipt = { id: string; endpointId: string; status: string; message: string | null; payload: string; createdAt: string };

export default function IntegrationsPage() {
  const session = useSession();
  const canManage = CAN_MANAGE.includes(session.role);

  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [targets, setTargets] = useState<Record<string, TargetField[]>>({});
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Integration | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .get<{ endpoints: Endpoint[]; receipts: Receipt[]; targets: Record<string, TargetField[]> }>("/api/org/inbound")
      .then((r) => { setEndpoints(r.endpoints); setReceipts(r.receipts); setTargets(r.targets); })
      .catch(() => setEndpoints([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // A platform counts as connected when it has a connection carrying its
  // name — created by the Connect button below, so the two stay in step.
  const connectedBySlug = useMemo(() => {
    const map = new Map<string, Endpoint>();
    for (const ep of endpoints) {
      const hit = INTEGRATIONS.find((i) => ep.name === i.name || ep.name.startsWith(`${i.name} `));
      if (hit && !map.has(hit.slug)) map.set(hit.slug, ep);
    }
    return map;
  }, [endpoints]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Integrations</h1>
        <p className="max-w-2xl text-sm text-ink-soft">
          Bring customers and invoices in from the software you already use. Pick a platform and we will set up
          the connection and show you exactly where to paste it on their side.
        </p>
      </div>

      {!canManage && (
        <Card><CardBody className="text-sm text-ink-soft">
          Integrations are set up by the account owner or an admin. You can see what is connected below.
        </CardBody></Card>
      )}

      {error && <Card><CardBody className="text-sm text-error">{error}</CardBody></Card>}

      {loading ? (
        <Card><CardBody className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-ink-soft" /></CardBody></Card>
      ) : (
        CATEGORIES.map((cat) => {
          const items = INTEGRATIONS.filter((i) => i.category === cat);
          if (!items.length) return null;
          return (
            <div key={cat}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">{cat}</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((i) => {
                  const ep = connectedBySlug.get(i.slug);
                  const live = ep?.active;
                  return (
                    <button
                      key={i.slug}
                      type="button"
                      onClick={() => setOpen(i)}
                      className="flex h-full flex-col rounded-xl border border-border bg-surface p-4 text-left transition hover:border-blue hover:shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-ink">{i.name}</span>
                        {i.kind === "builtin" ? (
                          <Badge tone="neutral">Built in</Badge>
                        ) : live ? (
                          <Badge tone="success">Live</Badge>
                        ) : ep ? (
                          <Badge tone="warning">Set up</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 flex-1 text-xs text-ink-soft">{i.summary}</p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue">
                        {ep ? "Open" : i.kind === "builtin" ? "Use it" : "Connect"} <ArrowRight className="h-3 w-3" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })
      )}

      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-ink">Not listed here?</p>
            <p className="text-xs text-ink-soft">
              Anything that can send an HTTP request works. Developers can read and write everything with an API
              key.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" href="/dashboard/settings/developers">API &amp; webhooks</Button>
            <Button variant="outline" href="/docs/api">Docs</Button>
          </div>
        </CardBody>
      </Card>

      {open && (
        <IntegrationModal
          integration={open}
          endpoint={connectedBySlug.get(open.slug) ?? null}
          receipts={receipts}
          targets={targets}
          canManage={canManage}
          onClose={() => setOpen(null)}
          onChanged={load}
          onError={setError}
        />
      )}
    </div>
  );
}

function IntegrationModal({
  integration, endpoint, receipts, targets, canManage, onClose, onChanged, onError,
}: {
  integration: Integration;
  endpoint: Endpoint | null;
  receipts: Receipt[];
  targets: Record<string, TargetField[]>;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
  onError: (s: string | null) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [map, setMap] = useState<Record<string, string>>(endpoint?.mapping ?? {});
  const [pasted, setPasted] = useState("");
  const [pasteError, setPasteError] = useState<string | null>(null);

  const url = endpoint ? `${typeof window === "undefined" ? "" : window.location.origin}/api/inbound/${endpoint.token}` : "";
  const mine = endpoint ? receipts.filter((r) => r.endpointId === endpoint.id) : [];
  const latest = mine[0];

  // Mapping works off a real payload when one has arrived, and off a pasted
  // example when none has. Most platforms show the shape they send in their
  // own docs or test screen, so pasting it removes a whole round trip —
  // configure there, send a test, come back, map — and the connection is
  // already mapped when the first real payload lands.
  const paths = useMemo(() => {
    const source = latest?.payload ?? (pasted.trim() ? pasted : null);
    if (!source) return [];
    try {
      return describePaths(JSON.parse(source));
    } catch {
      return [];
    }
  }, [latest, pasted]);

  const fieldList = endpoint ? targets[endpoint.entity] ?? [] : [];
  const missing = fieldList.filter((t) => t.required && !map[t.key]).map((t) => t.label);

  async function connect() {
    setCreating(true);
    onError(null);
    try {
      await api.post("/api/org/inbound", { name: integration.name, entity: integration.creates ?? "CUSTOMER" });
      onChanged();
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "Could not set that up.");
    } finally {
      setCreating(false);
    }
  }

  async function saveMapping(activate: boolean) {
    if (!endpoint) return;
    setSaving(true);
    onError(null);
    try {
      await api.patch(`/api/org/inbound/${endpoint.id}`, { mapping: map, ...(activate ? { active: true } : {}) });
      onChanged();
      if (activate) onClose();
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "Could not save that mapping.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={integration.name}>
      <div className="space-y-4">
        <p className="text-sm text-ink-soft">{integration.summary}</p>

        {integration.requirement && (
          <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-ink">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
            {integration.requirement}
          </p>
        )}

        {/* Already part of the product — send them there rather than
            inventing a second way to do the same thing. */}
        {integration.kind === "builtin" && (
          <>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-soft">
              {integration.steps.map((s, i) => (
                <li key={i}>
                  {s.text}
                  {s.note && <span className="block text-xs">{s.note}</span>}
                </li>
              ))}
            </ol>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>Close</Button>
              {integration.href && <Button href={integration.href}>Open import</Button>}
            </div>
          </>
        )}

        {integration.kind === "api" && (
          <>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-soft">
              {integration.steps.map((s, i) => <li key={i}>{s.text}</li>)}
            </ol>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>Close</Button>
              <Button href="/dashboard/settings/developers">Open API &amp; webhooks</Button>
            </div>
          </>
        )}

        {integration.kind === "inbound" && (
          <>
            {!endpoint ? (
              <>
                {/* Shown before connecting too, so the steps involved are
                    visible while deciding rather than only afterwards. */}
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">
                    What you will do in {integration.name}
                  </p>
                  <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-soft">
                    {integration.steps.map((s, i) => (
                      <li key={i}>
                        {s.text}
                        {s.note && <span className="block text-xs">{s.note}</span>}
                      </li>
                    ))}
                  </ol>
                </div>
                <p className="rounded-lg bg-bg p-3 text-xs text-ink-soft">
                  Connecting creates a URL that only this account can receive on. Nothing is created from what
                  arrives until you have seen a real payload and mapped its fields, so a test call cannot fill
                  your account with half-formed records.
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={onClose}>Cancel</Button>
                  <Button onClick={connect} disabled={!canManage || creating}>
                    {creating ? "Setting up…" : <><Plug className="mr-1 h-4 w-4" /> Connect {integration.name}</>}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">Your URL</p>
                  <div className="flex flex-wrap items-center gap-2 rounded-lg bg-bg p-2.5">
                    <code className="min-w-0 flex-1 break-all font-mono text-xs text-ink">{url}</code>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-blue hover:underline"
                    >
                      {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">
                    In {integration.name}
                  </p>
                  <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-soft">
                    {integration.steps.map((s, i) => (
                      <li key={i}>
                        {s.text}
                        {s.note && <span className="block text-xs">{s.note}</span>}
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="rounded-lg border border-border p-3">
                  {!latest && paths.length === 0 ? (
                    <div className="space-y-2">
                      <p className="text-sm text-ink-soft">
                        <span className="font-medium text-ink">Waiting for the first payload.</span> Once{" "}
                        {integration.name} sends one, its fields appear here and you can point them at ours.
                      </p>
                      <p className="text-xs text-ink-soft">
                        Do not want to wait? Paste an example of what {integration.name} sends — their docs or
                        test screen usually show it — and map it now, so the connection works from the first
                        real record.
                      </p>
                      <textarea
                        value={pasted}
                        onChange={(e) => { setPasted(e.target.value); setPasteError(null); }}
                        onBlur={() => {
                          if (!pasted.trim()) return;
                          try { JSON.parse(pasted); setPasteError(null); }
                          catch { setPasteError("That is not valid JSON — paste the whole payload, including the outer { }."); }
                        }}
                        rows={4}
                        aria-label="Example payload"
                        placeholder={'{ "properties": { "company": "Acme Traders" } }'}
                        className="w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                      />
                      {pasteError && <p className="text-xs text-error">{pasteError}</p>}
                    </div>
                  ) : (
                    <>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium text-ink">
                          Map the fields
                          {!latest && <span className="ml-2 text-xs font-normal text-ink-soft">from your pasted example</span>}
                        </p>
                        <button
                          type="button"
                          onClick={() => setMap(guessMapping(endpoint.entity, paths))}
                          className="text-xs font-semibold text-blue hover:underline"
                        >
                          Guess for me
                        </button>
                      </div>
                      <div className="max-h-64 space-y-1.5 overflow-y-auto">
                        {fieldList.map((t) => {
                          const chosen = map[t.key] ?? "";
                          const sample = paths.find((p) => p.path === chosen)?.sample;
                          return (
                            <div key={t.key} className="flex items-center justify-between gap-2">
                              {/* min-w-0 + truncate so a long sample value shrinks
                                  instead of pushing the dropdown onto its own line
                                  and misaligning the column. */}
                              <span className="flex min-w-0 items-baseline gap-2 text-sm text-ink">
                                <span className="shrink-0">
                                  {t.label}
                                  {t.required && <span className="ml-0.5 text-error">*</span>}
                                </span>
                                {sample && <span className="truncate font-mono text-xs text-ink-soft">{sample}</span>}
                              </span>
                              <select
                                value={chosen}
                                onChange={(e) => setMap((m) => ({ ...m, [t.key]: e.target.value }))}
                                aria-label={`Field for ${t.label}`}
                                className="w-52 shrink-0 rounded-lg border border-border bg-surface px-2 py-1 text-sm text-ink"
                              >
                                <option value="">— not mapped —</option>
                                {paths.map((p) => <option key={p.path} value={p.path}>{p.path}</option>)}
                              </select>
                            </div>
                          );
                        })}
                      </div>
                      {missing.length > 0 && (
                        <p className="mt-2 text-xs text-warning">
                          {missing.join(" and ")} still unmapped — without {missing.length === 1 ? "it" : "them"} every
                          payload would be rejected.
                        </p>
                      )}
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href="/dashboard/settings/developers" className="inline-flex items-center gap-1 text-xs text-blue hover:underline">
                    Payload history and advanced settings <ExternalLink className="h-3 w-3" />
                  </Link>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={onClose}>Close</Button>
                    {paths.length > 0 && (
                      <Button onClick={() => saveMapping(true)} disabled={saving || missing.length > 0 || !canManage}>
                        {saving ? "Saving…" : endpoint.active ? "Save" : "Save and go live"}
                      </Button>
                    )}
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
