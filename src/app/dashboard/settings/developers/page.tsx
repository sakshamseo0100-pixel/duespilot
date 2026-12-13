"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Loader2, Copy, Check, Trash2, AlertTriangle, ExternalLink } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { api, ApiError } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";
import { InboundConnections } from "@/components/dashboard/InboundConnections";

const CAN_MANAGE = ["OWNER", "ADMIN"];

type ApiKeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  scope: "READ" | "READ_WRITE";
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  createdBy: string | null;
};

type Endpoint = {
  id: string;
  url: string;
  description: string | null;
  events: string[];
  active: boolean;
  failureCount: number;
  lastStatus: number | null;
  lastAttemptAt: string | null;
  signingSecret: string;
};

type Delivery = {
  id: string;
  endpointId: string;
  event: string;
  status: "PENDING" | "DELIVERED" | "FAILED";
  attempts: number;
  responseCode: number | null;
  error: string | null;
  createdAt: string;
};

function CopyButton({ value, label }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
      className="inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline"
    >
      {done ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} {done ? "Copied" : label ?? "Copy"}
    </button>
  );
}

export default function DevelopersPage() {
  const session = useSession();
  const canManage = CAN_MANAGE.includes(session.role);

  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [availableEvents, setAvailableEvents] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newKey, setNewKey] = useState<{ name: string; key: string } | null>(null);
  const [addKeyOpen, setAddKeyOpen] = useState(false);
  const [addHookOpen, setAddHookOpen] = useState(false);

  const load = useCallback(() => {
    Promise.all([
      api.get<ApiKeyRow[]>("/api/org/api-keys"),
      api.get<{ endpoints: Endpoint[]; deliveries: Delivery[]; availableEvents: string[] }>("/api/org/webhooks"),
    ])
      .then(([k, w]) => {
        setKeys(k);
        setEndpoints(w.endpoints);
        setDeliveries(w.deliveries);
        setAvailableEvents(w.availableEvents);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Could not load developer settings."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function revokeKey(k: ApiKeyRow) {
    setError(null);
    try {
      await api.delete(`/api/org/api-keys/${k.id}`);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not revoke that key.");
    }
  }

  async function deleteHook(ep: Endpoint) {
    setError(null);
    try {
      await api.delete(`/api/org/webhooks/${ep.id}`);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not delete that endpoint.");
    }
  }

  async function toggleHook(ep: Endpoint) {
    setError(null);
    try {
      await api.patch(`/api/org/webhooks/${ep.id}`, { active: !ep.active });
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not update that endpoint.");
    }
  }

  if (!canManage) {
    return (
      <Card>
        <CardBody className="text-sm text-ink-soft">
          API keys and webhooks are managed by the account owner or an admin.
        </CardBody>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/settings" className="inline-flex items-center gap-1 text-sm text-blue hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to Settings
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-ink">API &amp; webhooks</h1>
        <p className="max-w-2xl text-sm text-ink-soft">
          Two ways in. If the other system can send a webhook, give it one of your inbound URLs and map its
          fields on screen — no code. If someone is writing code, give them an API key. Either way you get a
          signed call back to your own URL the moment something changes here.
        </p>
        <Link href="/docs/api" target="_blank" className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-blue hover:underline">
          Read the API documentation <ExternalLink className="h-3 w-3" />
        </Link>
      </div>

      {error && (
        <Card>
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-error">{error}</p>
            <Button href="/dashboard/billing" size="sm">Upgrade Plan</Button>
          </CardBody>
        </Card>
      )}

      {newKey && (
        <Card>
          <CardBody className="space-y-2">
            <p className="text-sm font-semibold text-ink">Here is your new key — copy it now.</p>
            <p className="text-xs text-ink-soft">
              This is the only time it will be shown. We store only a hash of it, so we cannot show it again or
              recover it. If you lose it, revoke it and create another.
            </p>
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-bg p-3">
              <code className="break-all font-mono text-xs text-ink">{newKey.key}</code>
              <CopyButton value={newKey.key} />
            </div>
            <Button variant="outline" onClick={() => setNewKey(null)}>Done</Button>
          </CardBody>
        </Card>
      )}

      <InboundConnections baseUrl={typeof window === "undefined" ? "" : window.location.origin} />

      <Card>
        <CardHeader className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-ink">API keys</h2>
            <p className="text-xs text-ink-soft">Send as <span className="font-mono">Authorization: Bearer &lt;key&gt;</span></p>
          </div>
          <Button variant="outline" onClick={() => setAddKeyOpen(true)}>
            <Plus className="mr-1 h-4 w-4" /> New key
          </Button>
        </CardHeader>
        <CardBody className="p-0">
          {loading ? (
            <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-ink-soft" /></div>
          ) : keys.length === 0 ? (
            <p className="px-4 py-6 text-sm text-ink-soft">No keys yet. Create one to let another system read or write your data.</p>
          ) : (
            <div className="divide-y divide-border">
              {keys.map((k) => (
                <div key={k.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink">{k.name}</span>
                      <Badge tone={k.scope === "READ_WRITE" ? "warning" : "neutral"}>
                        {k.scope === "READ_WRITE" ? "Read & write" : "Read only"}
                      </Badge>
                      {k.revokedAt && <Badge tone="error">Revoked</Badge>}
                    </div>
                    <p className="text-xs text-ink-soft">
                      <span className="font-mono">{k.keyPrefix}…</span>
                      {k.createdBy && ` · created by ${k.createdBy}`}
                      {" · "}
                      {k.lastUsedAt ? `last used ${new Date(k.lastUsedAt).toLocaleDateString("en-IN")}` : "never used"}
                    </p>
                  </div>
                  {!k.revokedAt && (
                    <button onClick={() => revokeKey(k)} className="inline-flex items-center gap-1 text-xs text-ink-soft hover:text-error">
                      <Trash2 className="h-3 w-3" /> Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-ink">Webhook endpoints</h2>
            <p className="text-xs text-ink-soft">We POST to your URL when something happens here.</p>
          </div>
          <Button variant="outline" onClick={() => setAddHookOpen(true)}>
            <Plus className="mr-1 h-4 w-4" /> Add endpoint
          </Button>
        </CardHeader>
        <CardBody className="p-0">
          {endpoints.length === 0 ? (
            <p className="px-4 py-6 text-sm text-ink-soft">
              No endpoints yet. Add one and every event you pick is sent there, signed so you can verify it came
              from us.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {endpoints.map((ep) => (
                <div key={ep.id} className="space-y-2 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="break-all font-mono text-sm text-ink">{ep.url}</span>
                        <Badge tone={ep.active ? "success" : "neutral"}>{ep.active ? "Active" : "Paused"}</Badge>
                      </div>
                      <p className="text-xs text-ink-soft">
                        {ep.events.join(", ")}
                        {ep.lastAttemptAt && ` · last call ${ep.lastStatus ?? "no response"} at ${new Date(ep.lastAttemptAt).toLocaleString("en-IN")}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button onClick={() => toggleHook(ep)} className="text-xs font-semibold text-blue hover:underline">
                        {ep.active ? "Pause" : "Resume"}
                      </button>
                      <button onClick={() => deleteHook(ep)} className="text-ink-soft hover:text-error">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {!ep.active && ep.failureCount >= 20 && (
                    <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 p-2 text-xs text-ink">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                      Paused automatically after 20 failures in a row. Fix the endpoint, then resume — pausing
                      stops us calling a server that has gone away.
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                    <span>Signing secret:</span>
                    <code className="break-all font-mono">{ep.signingSecret.slice(0, 14)}…</code>
                    <CopyButton value={ep.signingSecret} label="Copy secret" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {deliveries.length > 0 && (
        <Card>
          <CardHeader><h2 className="font-semibold text-ink">Recent deliveries</h2></CardHeader>
          <CardBody className="p-0">
            <div className="divide-y divide-border text-sm">
              {deliveries.map((d) => (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                  <span className="font-mono text-xs text-ink">{d.event}</span>
                  <span className="flex items-center gap-2 text-xs text-ink-soft">
                    <Badge tone={d.status === "DELIVERED" ? "success" : d.status === "FAILED" ? "error" : "warning"}>
                      {d.status === "PENDING" ? "Retrying" : d.status === "DELIVERED" ? "Delivered" : "Gave up"}
                    </Badge>
                    {d.responseCode ?? "no response"} · {d.attempts} attempt{d.attempts === 1 ? "" : "s"}
                    {d.error && ` · ${d.error}`}
                    {" · "}
                    {new Date(d.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      {addKeyOpen && <AddKeyModal onClose={() => setAddKeyOpen(false)} onCreated={(k) => { setAddKeyOpen(false); setNewKey(k); load(); }} />}
      {addHookOpen && <AddHookModal events={availableEvents} onClose={() => setAddHookOpen(false)} onCreated={() => { setAddHookOpen(false); load(); }} />}
    </div>
  );
}

function AddKeyModal({ onClose, onCreated }: { onClose: () => void; onCreated: (k: { name: string; key: string }) => void }) {
  const [name, setName] = useState("");
  const [scope, setScope] = useState<"READ" | "READ_WRITE">("READ");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Modal open onClose={onClose} title="New API key">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          setError(null);
          try {
            const res = await api.post<{ name: string; key: string }>("/api/org/api-keys", { name, scope });
            onCreated(res);
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "Could not create that key.");
          } finally {
            setSaving(false);
          }
        }}
      >
        {error && <p className="rounded-lg border border-error/30 bg-red-50 px-3 py-2 text-sm text-error">{error}</p>}

        <label className="block text-sm">
          <span className="font-medium text-ink">What is this key for?</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Tally sync, Zapier, our ERP"
            autoFocus
            className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
          <span className="mt-1 block text-xs text-ink-soft">
            Name it after the system that will use it, so you know what breaks if you revoke it.
          </span>
        </label>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ink">Access</legend>
          <label className="flex items-start gap-2 text-sm">
            <input type="radio" checked={scope === "READ"} onChange={() => setScope("READ")} className="mt-1 accent-blue" />
            <span>
              <span className="font-medium text-ink">Read only</span>
              <span className="block text-xs text-ink-soft">Can list customers, invoices and payments. Cannot change anything.</span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="radio" checked={scope === "READ_WRITE"} onChange={() => setScope("READ_WRITE")} className="mt-1 accent-blue" />
            <span>
              <span className="font-medium text-ink">Read and write</span>
              <span className="block text-xs text-ink-soft">Can also create customers, invoices and payments. Give this only to systems you control.</span>
            </span>
          </label>
        </fieldset>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving || !name.trim()}>{saving ? "Creating…" : "Create key"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function AddHookModal({ events, onClose, onCreated }: { events: string[]; onClose: () => void; onCreated: () => void }) {
  const [url, setUrl] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Modal open onClose={onClose} title="Add a webhook endpoint">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          setError(null);
          try {
            await api.post("/api/org/webhooks", { url, events: picked });
            onCreated();
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "Could not add that endpoint.");
          } finally {
            setSaving(false);
          }
        }}
      >
        {error && <p className="rounded-lg border border-error/30 bg-red-50 px-3 py-2 text-sm text-error">{error}</p>}

        <label className="block text-sm">
          <span className="font-medium text-ink">URL</span>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://hooks.zapier.com/..."
            autoFocus
            className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
          <span className="mt-1 block text-xs text-ink-soft">
            Must be https and reachable from the internet.
          </span>
        </label>

        <fieldset>
          <legend className="text-sm font-medium text-ink">Which events?</legend>
          <div className="mt-2 space-y-1.5">
            {events.map((ev) => (
              <label key={ev} className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={picked.includes(ev)}
                  onChange={(e) => setPicked((p) => (e.target.checked ? [...p, ev] : p.filter((x) => x !== ev)))}
                  className="h-4 w-4 accent-blue"
                />
                <span className="font-mono text-xs">{ev}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving || !url.trim() || picked.length === 0}>
            {saving ? "Adding…" : "Add endpoint"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
