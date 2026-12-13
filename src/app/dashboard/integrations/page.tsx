"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Plug, Check, Copy, ArrowRight, Loader2, ExternalLink, AlertTriangle, RefreshCw, Unplug, ChevronDown,
  UploadCloud, Building2, Receipt, Landmark, Users,
} from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { api, ApiError } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";
import { INTEGRATIONS, CATEGORIES, type Integration } from "@/lib/integrations-catalog";
import { describePaths, guessMapping, type TargetField } from "@/lib/inbound";

type OAuthConnection = {
  provider: "HUBSPOT" | "ZOHO";
  accountLabel: string | null;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  connectedAt: string;
};

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  "not-authorized": "Only the account owner or an admin can connect a CRM.",
  "plan-upgrade-required": "CRM connect is a Growth-plan feature. Upgrade your plan to connect HubSpot or Zoho.",
  "hubspot-not-configured": "HubSpot connect isn't set up on this server yet.",
  "zoho-not-configured": "Zoho connect isn't set up on this server yet.",
  "hubspot-declined": "HubSpot connection was cancelled.",
  "zoho-declined": "Zoho connection was cancelled.",
  "hubspot-invalid-state": "That HubSpot connection link had expired — please try connecting again.",
  "zoho-invalid-state": "That Zoho connection link had expired — please try connecting again.",
  "hubspot-connect-failed": "Could not finish connecting to HubSpot. Please try again.",
  "zoho-connect-failed": "Could not finish connecting to Zoho. Please try again.",
};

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
  const [oauthConnections, setOauthConnections] = useState<OAuthConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Integration | null>(null);
  // Both read once from the OAuth callback redirect's query params (see
  // /api/integrations/oauth/{hubspot,zoho}/callback) via a lazy initializer
  // rather than an effect, so there is no setState call inside a useEffect
  // body to trigger the cascading-render lint rule. The query string itself
  // is stripped from the URL in a separate, state-free effect below.
  const [error, setError] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const oauthError = new URLSearchParams(window.location.search).get("oauthError");
    return oauthError ? OAUTH_ERROR_MESSAGES[oauthError] ?? "Something went wrong connecting that CRM." : null;
  });
  const [notice, setNotice] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const connected = new URLSearchParams(window.location.search).get("connected");
    return connected ? `Connected to ${connected === "hubspot" ? "HubSpot" : "Zoho CRM"}.` : null;
  });

  const load = useCallback(() => {
    Promise.all([
      api.get<{ endpoints: Endpoint[]; receipts: Receipt[]; targets: Record<string, TargetField[]> }>("/api/org/inbound"),
      api.get<{ connections: OAuthConnection[] }>("/api/integrations/oauth").catch(() => ({ connections: [] })),
    ])
      .then(([inbound, oauth]) => {
        setEndpoints(inbound.endpoints);
        setReceipts(inbound.receipts);
        setTargets(inbound.targets);
        setOauthConnections(oauth.connections);
      })
      .catch(() => setEndpoints([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Strips the OAuth callback's query params once they've been read above,
  // so refreshing the page doesn't re-show the banner. No React state is
  // touched here — just the URL — so this doesn't trip the "no setState in
  // an effect" rule.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("connected") && !params.has("oauthError")) return;
    params.delete("connected");
    params.delete("oauthError");
    const rest = params.toString();
    window.history.replaceState(null, "", rest ? `?${rest}` : window.location.pathname);
  }, []);

  // A webhook platform counts as connected when it has an inbound
  // connection carrying its name — created by the Connect button below, so
  // the two stay in step.
  const connectedBySlug = useMemo(() => {
    const map = new Map<string, Endpoint>();
    for (const ep of endpoints) {
      const hit = INTEGRATIONS.find((i) => ep.name === i.name || ep.name.startsWith(`${i.name} `));
      if (hit && !map.has(hit.slug)) map.set(hit.slug, ep);
    }
    return map;
  }, [endpoints]);

  const oauthByProvider = useMemo(() => {
    const map = new Map<string, OAuthConnection>();
    for (const c of oauthConnections) map.set(c.provider, c);
    return map;
  }, [oauthConnections]);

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

      {notice && (
        <Card><CardBody className="flex items-center justify-between gap-3 text-sm text-success">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs text-ink-soft hover:underline">Dismiss</button>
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
                  const oauth = i.oauthProvider ? oauthByProvider.get(i.oauthProvider) : undefined;
                  const live = ep?.active || Boolean(oauth);
                  const setUp = Boolean(ep) || Boolean(oauth);
                  return (
                    <button
                      key={i.slug}
                      type="button"
                      onClick={() => setOpen(i)}
                      className="flex h-full flex-col rounded-xl border border-border bg-surface p-4 text-left transition hover:border-blue hover:shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-ink">{i.name}</span>
                        {i.importHub ? (
                          <Badge tone="neutral">Universal import</Badge>
                        ) : i.kind === "builtin" ? (
                          <Badge tone="neutral">Built in</Badge>
                        ) : live ? (
                          <Badge tone="success">Live</Badge>
                        ) : setUp ? (
                          <Badge tone="warning">Set up</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 flex-1 text-xs text-ink-soft">{i.summary}</p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue">
                        {setUp ? "Open" : i.kind === "builtin" ? "Use it" : "Connect"} <ArrowRight className="h-3 w-3" />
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
          oauthConnection={open.oauthProvider ? oauthByProvider.get(open.oauthProvider) ?? null : null}
          receipts={receipts}
          targets={targets}
          canManage={canManage}
          onClose={() => setOpen(null)}
          onChanged={load}
          onError={setError}
          onSwitchTo={(slug) => setOpen(INTEGRATIONS.find((x) => x.slug === slug) ?? null)}
        />
      )}
    </div>
  );
}

// The one-click OAuth section shown above the webhook steps for platforms
// that have oauthProvider set (HubSpot, Zoho). Pulls contacts via their API
// instead of waiting for a push, so it works on every plan — see the
// comment at the top of src/lib/hubspot-oauth.ts for why this exists
// alongside the webhook route rather than instead of it.
function OAuthConnectSection({
  integration, connection, canManage, onChanged, onError,
}: {
  integration: Integration;
  connection: OAuthConnection | null;
  canManage: boolean;
  onChanged: () => void;
  onError: (s: string | null) => void;
}) {
  const [syncing, setSyncing] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [lastResult, setLastResult] = useState<string | null>(null);
  const provider = integration.oauthProvider!;
  const label = provider === "HUBSPOT" ? "HubSpot" : "Zoho CRM";

  async function sync() {
    setSyncing(true);
    setLastResult(null);
    onError(null);
    try {
      const r = await api.post<{ created: number; skipped: number; limited: boolean; fetched: number }>(
        `/api/integrations/oauth/${provider.toLowerCase()}/sync`,
        {}
      );
      setLastResult(
        `Checked ${r.fetched} contact${r.fetched === 1 ? "" : "s"} — created ${r.created}, already had ${r.skipped}.` +
          (r.limited ? " Stopped early: you are at your plan's customer limit." : "")
      );
      onChanged();
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "Sync failed.");
    } finally {
      setSyncing(false);
    }
  }

  async function disconnect() {
    setDisconnecting(true);
    onError(null);
    try {
      await api.post(`/api/integrations/oauth/${provider.toLowerCase()}/disconnect`, {});
      onChanged();
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "Could not disconnect.");
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <div className="rounded-lg border border-blue/30 bg-blue/5 p-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-blue">Recommended: one-click connect</p>
      {connection ? (
        <div className="space-y-2">
          <p className="text-sm text-ink">
            Connected{connection.accountLabel ? <> as <span className="font-medium">{connection.accountLabel}</span></> : ""}.
          </p>
          <p className="text-xs text-ink-soft">
            {connection.lastSyncedAt
              ? `Last synced ${new Date(connection.lastSyncedAt).toLocaleString()}.`
              : "Not synced yet — click Sync now to bring in contacts as customers."}
          </p>
          {connection.lastSyncError && (
            <p className="flex items-start gap-1.5 text-xs text-error">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Last sync failed: {connection.lastSyncError}
            </p>
          )}
          {lastResult && <p className="text-xs text-ink">{lastResult}</p>}
          <div className="flex gap-2 pt-1">
            <Button size="sm" onClick={sync} disabled={!canManage || syncing}>
              <RefreshCw className={`mr-1 h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} /> {syncing ? "Syncing…" : "Sync now"}
            </Button>
            <Button size="sm" variant="outline" onClick={disconnect} disabled={!canManage || disconnecting}>
              <Unplug className="mr-1 h-3.5 w-3.5" /> {disconnecting ? "Disconnecting…" : "Disconnect"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-ink-soft">
            Authorize DuesPilot in {label} and we pull contacts in as customers — works on every {label} plan,
            no webhook or workflow to build.
          </p>
          {canManage ? (
            // A plain anchor, not Button's href (which renders a Next
            // <Link> and may prefetch this route) — this is a GET redirect
            // straight to the provider's consent screen, the same way the
            // existing Google sign-in link in LoginForm.tsx does it.
            <a
              href={`/api/integrations/oauth/${provider.toLowerCase()}/start`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm shadow-blue/20 hover:bg-[#1d4ed8]"
            >
              <Plug className="h-3.5 w-3.5" /> Connect to {label}
            </a>
          ) : (
            <p className="text-xs text-ink-soft">Only the account owner or an admin can connect this.</p>
          )}
        </div>
      )}
    </div>
  );
}

function AdvancedWebhookDisclosure({ children }: { children: React.ReactNode }) {
  const [openSection, setOpenSection] = useState(false);
  return (
    <div className="border-t border-border pt-3">
      <button
        type="button"
        onClick={() => setOpenSection((v) => !v)}
        className="flex w-full items-center justify-between text-xs font-semibold uppercase tracking-wide text-ink-soft"
      >
        Advanced: push data via webhook instead
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${openSection ? "rotate-180" : ""}`} />
      </button>
      {openSection && <div className="mt-3 space-y-4">{children}</div>}
    </div>
  );
}

// The CRM logos shown in the "Connect CRM" tile below. HubSpot/Zoho and
// "Other CRM" (via the API/webhook card) actually work today; the rest are
// listed so people searching for their own platform know it is on the
// roadmap rather than wondering if DuesPilot even considered it, but are
// not clickable yet.
const CRM_PLATFORMS: { name: string; slug: string | null }[] = [
  { name: "HubSpot", slug: "hubspot" },
  { name: "Salesforce", slug: null },
  { name: "Zoho", slug: "zoho" },
  { name: "Freshsales", slug: null },
  { name: "Pipedrive", slug: null },
  { name: "LeadSquared", slug: null },
  { name: "Other CRM", slug: "custom" },
];

const IMPORT_TYPES: { label: string; status: "Supported" | "If supplied"; href: string; icon: React.ElementType }[] = [
  { label: "Customers / Contacts", status: "Supported", href: "/dashboard/customers/import", icon: Users },
  { label: "Companies", status: "Supported", href: "/dashboard/customers/import", icon: Building2 },
  { label: "Invoices / Outstanding balances", status: "If supplied", href: "/dashboard/invoices/import", icon: Receipt },
  { label: "Payment history", status: "If supplied", href: "/dashboard/reconciliation/bank-import", icon: Landmark },
];

// The single front door for bringing customer data in: a file upload or a
// CRM connection, side by side, plus what each route actually brings in —
// rather than someone having to guess which of several cards is the right
// one. Tapping a tile narrows to that path; "Back" returns to the menu.
function ImportHubBody({ onSwitchTo, onClose }: { onSwitchTo: (slug: string) => void; onClose: () => void }) {
  const [tab, setTab] = useState<"menu" | "csv" | "crm">("menu");

  const Tiles = (
    <div className="grid gap-3 sm:grid-cols-2">
      <button
        type="button"
        onClick={() => setTab("csv")}
        className="flex flex-col items-center gap-2 rounded-xl border border-border bg-surface p-5 text-center transition hover:border-blue hover:shadow-sm"
      >
        <UploadCloud className="h-6 w-6 text-ink-soft" />
        <span className="font-semibold text-ink">Excel / CSV</span>
        <span className="text-xs text-ink-soft">Upload a file</span>
      </button>
      <button
        type="button"
        onClick={() => setTab("crm")}
        className="flex flex-col items-center gap-2 rounded-xl border border-border bg-surface p-5 text-center transition hover:border-blue hover:shadow-sm"
      >
        <Plug className="h-6 w-6 text-ink-soft" />
        <span className="font-semibold text-ink">Connect CRM</span>
        <span className="text-xs text-ink-soft">API / OAuth</span>
      </button>
    </div>
  );

  if (tab === "csv") {
    return (
      <div className="space-y-4">
        {Tiles}
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">What would you like to import?</p>
          <div className="space-y-1.5">
            {IMPORT_TYPES.map((t) => (
              <Link
                key={t.label}
                href={t.href}
                className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 transition hover:border-blue hover:bg-bg"
              >
                <span className="flex items-center gap-2 text-sm text-ink">
                  <t.icon className="h-4 w-4 text-ink-soft" /> {t.label}
                </span>
                <span className="flex items-center gap-2 text-xs text-ink-soft">
                  <Badge tone={t.status === "Supported" ? "success" : "neutral"}>{t.status}</Badge>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            ))}
          </div>
        </div>
        <div className="flex justify-between">
          <Button variant="outline" onClick={() => setTab("menu")}>Back</Button>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    );
  }

  if (tab === "crm") {
    return (
      <div className="space-y-4">
        {Tiles}
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Supported CRM platforms</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CRM_PLATFORMS.map((p) =>
              p.slug ? (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => onSwitchTo(p.slug!)}
                  className="rounded-lg border border-border bg-surface px-3 py-2 text-center text-sm font-medium text-ink transition hover:border-blue hover:bg-bg"
                >
                  {p.name}
                </button>
              ) : (
                <div
                  key={p.name}
                  className="flex flex-col items-center gap-1 rounded-lg border border-dashed border-border px-3 py-2 text-center opacity-60"
                >
                  <span className="text-sm font-medium text-ink">{p.name}</span>
                  <span className="text-[10px] uppercase tracking-wide text-ink-soft">Coming soon</span>
                </div>
              )
            )}
          </div>
          <p className="mt-2 text-xs text-ink-soft">
            Don&apos;t see your CRM? &quot;Other CRM&quot; connects any platform that can call an API or send a
            webhook — including ones not listed by name here.
          </p>
        </div>
        <div className="flex justify-between">
          <Button variant="outline" onClick={() => setTab("menu")}>Back</Button>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {Tiles}
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Supported CRM platforms</p>
        <div className="flex flex-wrap gap-1.5">
          {CRM_PLATFORMS.map((p) => (
            <Badge key={p.name} tone={p.slug ? "neutral" : "neutral"}>{p.name}</Badge>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">What would you like to import?</p>
        <div className="space-y-1.5">
          {IMPORT_TYPES.map((t) => (
            <div key={t.label} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <span className="flex items-center gap-2 text-sm text-ink">
                <t.icon className="h-4 w-4 text-ink-soft" /> {t.label}
              </span>
              <Badge tone={t.status === "Supported" ? "success" : "neutral"}>{t.status}</Badge>
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-end">
        <Button variant="outline" onClick={onClose}>Close</Button>
      </div>
    </div>
  );
}

function IntegrationModal({
  integration, endpoint, oauthConnection, receipts, targets, canManage, onClose, onChanged, onError, onSwitchTo,
}: {
  integration: Integration;
  endpoint: Endpoint | null;
  oauthConnection: OAuthConnection | null;
  receipts: Receipt[];
  targets: Record<string, TargetField[]>;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
  onError: (s: string | null) => void;
  onSwitchTo: (slug: string) => void;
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

  const inboundSteps = (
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
  );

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

        {/* The import front door gets its own richer body (upload + CRM
            connect side by side) instead of the plain numbered-steps one
            every other builtin card uses. */}
        {integration.kind === "builtin" && integration.importHub && (
          <ImportHubBody onSwitchTo={onSwitchTo} onClose={onClose} />
        )}

        {/* Already part of the product — send them there rather than
            inventing a second way to do the same thing. */}
        {integration.kind === "builtin" && !integration.importHub && (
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

        {integration.oauthProvider && (
          <OAuthConnectSection
            integration={integration}
            connection={oauthConnection}
            canManage={canManage}
            onChanged={onChanged}
            onError={onError}
          />
        )}

        {integration.kind === "inbound" && (
          integration.oauthProvider ? <AdvancedWebhookDisclosure>{inboundSteps}</AdvancedWebhookDisclosure> : inboundSteps
        )}
      </div>
    </Modal>
  );
}

