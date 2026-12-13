"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Menu,
  X,
  Bell,
  Info,
  LogOut,
  Search,
  Loader2,
  UserCircle2,
  Settings as SettingsIcon,
  Sun,
  Moon,
  CreditCard,
  FileText,
  Users,
  CreditCard as PaymentIcon,
  BellRing,
  ShieldAlert,
  LifeBuoy,
  Sparkles,
  Building2,
  ChevronDown,
} from "lucide-react";
import { Sidebar } from "./Sidebar";
import { useSession, initials, ROLE_LABELS } from "./SessionContext";
import { useTheme } from "./ThemeProvider";
import { api } from "@/lib/api-client";

const TITLES: Record<string, string> = {
  "/dashboard": "Overview",
  "/dashboard/invoices": "Invoices",
  "/dashboard/customers": "Customers",
  "/dashboard/collections": "Collections Worklist",
  "/dashboard/followups": "Payment Follow-ups",
  "/dashboard/reminders": "Reminders",
  "/dashboard/reconciliation": "Reconciliation",
  "/dashboard/disputes": "Disputes",
  "/dashboard/reports": "Reports",
  "/dashboard/team": "Team & Users",
  "/dashboard/settings": "Settings",
  "/dashboard/billing": "Plan & Billing",
  "/dashboard/profile": "My Profile",
  "/dashboard/support": "Help & Support",
};

type SearchResult = {
  customers: { id: string; businessName: string; code: string }[];
  invoices: { id: string; invoiceNumber: string; customerId: string; amount: number; status: string }[];
};

type NotificationItem = {
  id: string;
  type: "PAYMENT" | "FOLLOWUP" | "DISPUTE" | "TICKET" | "SUBSCRIPTION" | "SYSTEM";
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

const NOTIF_ICONS: Record<NotificationItem["type"], typeof Bell> = {
  PAYMENT: PaymentIcon,
  FOLLOWUP: BellRing,
  DISPUTE: ShieldAlert,
  TICKET: LifeBuoy,
  SUBSCRIPTION: Sparkles,
  SYSTEM: Bell,
};

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

function useClickOutside(ref: React.RefObject<HTMLElement | null>, onOutside: () => void) {
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onOutside();
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [ref, onOutside]);
}

function GlobalSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResult | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useClickOutside(boxRef, () => setOpen(false));

  useEffect(() => {
    // All state updates happen inside this timeout callback (i.e.
    // asynchronously), never synchronously in the effect body itself — both
    // the debounce and the "query too short" reset.
    const q = query.trim();
    const t = setTimeout(() => {
      if (q.length < 2) {
        setResults(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      api
        .get<SearchResult>(`/api/search?q=${encodeURIComponent(q)}`)
        .then(setResults)
        .catch(() => setResults({ customers: [], invoices: [] }))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const hasAny = results && (results.customers.length > 0 || results.invoices.length > 0);

  return (
    <div ref={boxRef} className="relative hidden sm:block">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search customers, invoices…"
          className="w-56 rounded-lg border border-border bg-bg py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-soft focus:w-72 focus:border-blue/40 focus:bg-surface focus:outline-none transition-all"
        />
      </div>

      {open && query.trim().length >= 2 && (
        <div className="absolute left-0 top-11 z-40 w-80 overflow-hidden rounded-lg border border-border bg-surface shadow-xl animate-dropdown">
          {loading ? (
            <div className="flex items-center justify-center gap-2 px-4 py-6 text-sm text-ink-soft">
              <Loader2 className="h-4 w-4 animate-spin" /> Searching…
            </div>
          ) : !hasAny ? (
            <p className="px-4 py-6 text-center text-sm text-ink-soft">No results for &ldquo;{query}&rdquo;.</p>
          ) : (
            <div className="max-h-96 overflow-y-auto py-1">
              {results!.customers.length > 0 && (
                <div>
                  <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Customers</p>
                  {results!.customers.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        setOpen(false);
                        setQuery("");
                        router.push(`/dashboard/customers/${c.id}`);
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-bg"
                    >
                      <Users className="h-3.5 w-3.5 shrink-0 text-ink-soft" />
                      <span className="truncate text-ink">{c.businessName}</span>
                      <span className="ml-auto shrink-0 text-xs text-ink-soft">{c.code}</span>
                    </button>
                  ))}
                </div>
              )}
              {results!.invoices.length > 0 && (
                <div>
                  <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Invoices</p>
                  {results!.invoices.map((inv) => (
                    <button
                      key={inv.id}
                      onClick={() => {
                        setOpen(false);
                        setQuery("");
                        router.push(`/dashboard/invoices?search=${encodeURIComponent(inv.invoiceNumber)}`);
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-bg"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0 text-ink-soft" />
                      <span className="truncate text-ink">{inv.invoiceNumber}</span>
                      <span className="ml-auto shrink-0 text-xs text-ink-soft">₹{inv.amount.toLocaleString("en-IN")}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function NotificationsBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  // Starts true via the initializer (not set synchronously inside the mount
  // effect) and only flips in the async .finally() below, matching the
  // fetch-on-mount pattern used elsewhere in the dashboard.
  const [loading, setLoading] = useState(true);
  const boxRef = useRef<HTMLDivElement>(null);
  useClickOutside(boxRef, () => setOpen(false));

  function load() {
    api
      .get<{ items: NotificationItem[]; unreadCount: number }>("/api/notifications")
      .then((d) => {
        setItems(d.items);
        setUnreadCount(d.unreadCount);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    // Light polling so the unread count stays roughly fresh without a
    // websocket — every 60s is plenty for this kind of notification.
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, []);

  async function markAllRead() {
    await api.post("/api/notifications");
    setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    setUnreadCount(0);
  }

  async function openItem(n: NotificationItem) {
    if (!n.readAt) {
      await api.post("/api/notifications/mark-read", { ids: [n.id] });
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setOpen(false);
    if (n.link) router.push(n.link);
  }

  return (
    <div ref={boxRef} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-9 w-9 items-center justify-center rounded-full bg-bg text-ink-soft"
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-40 w-80 overflow-hidden rounded-lg border border-border bg-surface shadow-xl animate-dropdown">
          <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
            <p className="text-sm font-semibold text-ink">Notifications</p>
            {unreadCount > 0 && (
              <button onClick={markAllRead} className="text-xs font-medium text-blue hover:underline">
                Mark all as read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center gap-2 px-4 py-6 text-sm text-ink-soft">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading…
              </div>
            ) : items.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-ink-soft">You&rsquo;re all caught up.</p>
            ) : (
              items.map((n) => {
                const Icon = NOTIF_ICONS[n.type];
                return (
                  <button
                    key={n.id}
                    onClick={() => openItem(n)}
                    className="flex w-full items-start gap-2.5 border-b border-border px-3 py-2.5 text-left last:border-0 hover:bg-bg"
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-light text-blue">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className={`truncate text-sm ${n.readAt ? "text-ink-soft" : "font-semibold text-ink"}`}>
                          {n.title}
                        </span>
                        {!n.readAt && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue" />}
                      </span>
                      {n.body && <span className="mt-0.5 block truncate text-xs text-ink-soft">{n.body}</span>}
                      <span className="mt-0.5 block text-xs text-ink-soft">{timeAgo(n.createdAt)}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function OrgSwitcher() {
  const user = useSession();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  useClickOutside(boxRef, () => setOpen(false));

  return (
    <div ref={boxRef} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex max-w-[6.5rem] shrink-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-left hover:bg-bg sm:max-w-[12rem]"
        aria-label="Organization menu"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-navy text-white">
          <Building2 className="h-3.5 w-3.5" />
        </span>
        <span className="truncate text-sm font-bold text-ink">{user.organizationName}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-ink-soft" />
      </button>
      {open && (
        <div className="absolute left-0 top-11 w-64 rounded-lg border border-border bg-surface p-2 text-sm shadow-lg animate-dropdown">
          <p className="truncate px-2 py-1 font-semibold text-ink">{user.organizationName}</p>
          <p className="truncate px-2 pb-2 text-xs text-ink-soft">You&apos;re signed in as {ROLE_LABELS[user.role]}</p>
          <div className="border-t border-border pt-1">
            <Link
              href="/dashboard/settings"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-ink hover:bg-bg"
            >
              <SettingsIcon className="h-4 w-4" /> Organization Settings
            </Link>
            <Link
              href="/dashboard/billing"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-ink hover:bg-bg"
            >
              <CreditCard className="h-4 w-4" /> Billing &amp; Plan
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

// Light/dark switch. Lives in the top bar (next to notifications) so it's
// one click from every page without taking a sidebar row.
function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft hover:bg-bg hover:text-ink"
    >
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

// Settings is one of the most-visited pages, so it gets its own icon in the
// top bar beside notifications instead of living only inside the account
// menu. It stays highlighted while you're anywhere under /dashboard/settings.
function SettingsButton() {
  const pathname = usePathname();
  const active = pathname?.startsWith("/dashboard/settings") ?? false;
  return (
    <Link
      href="/dashboard/settings"
      aria-label="Settings"
      title="Settings"
      aria-current={active ? "page" : undefined}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-bg hover:text-ink ${
        active ? "bg-bg text-ink" : "text-ink-soft"
      }`}
    >
      <SettingsIcon className="h-5 w-5" />
    </Link>
  );
}

function ProfileMenu() {
  const router = useRouter();
  const user = useSession();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  useClickOutside(boxRef, () => setOpen(false));

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div ref={boxRef} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        data-tour="account-menu"
        className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-blue text-sm font-semibold text-white"
        aria-label="Account menu"
      >
        {user.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          initials(user.name)
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-11 w-56 rounded-lg border border-border bg-surface p-2 text-sm shadow-lg animate-dropdown">
          <p className="truncate px-2 py-1 font-semibold text-ink">{user.name}</p>
          <p className="truncate px-2 pb-2 text-xs text-ink-soft">{ROLE_LABELS[user.role]}</p>
          <div className="border-t border-border pt-1">
            <Link
              href="/dashboard/profile"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-ink hover:bg-bg"
            >
              <UserCircle2 className="h-4 w-4" /> My Profile
            </Link>
            <Link
              href="/dashboard/settings"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-ink hover:bg-bg"
            >
              <SettingsIcon className="h-4 w-4" /> Account Details
            </Link>
            <Link
              href="/dashboard/billing"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-ink hover:bg-bg"
            >
              <CreditCard className="h-4 w-4" /> Subscription &amp; Billing
            </Link>
          </div>
          <div className="border-t border-border pt-1">
            <button
              onClick={logout}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-ink hover:bg-bg"
            >
              <LogOut className="h-4 w-4" /> Log out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Topbar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const title =
    TITLES[pathname ?? ""] ??
    (pathname?.startsWith("/dashboard/customers/")
      ? "Customer Profile"
      : pathname?.startsWith("/dashboard/support/")
        ? "Support Ticket"
        : "Dashboard");

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-surface px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <button
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-ink lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <OrgSwitcher />
          {/* On the Overview page itself the greeting heading already says
              where you are, so the literal "Overview" label would just be
              noise next to the org name. Every other page still needs it —
              it's also the onboarding tour's mobile fallback target, so it
              must stay visible (never `hidden`) at every breakpoint. */}
          {pathname !== "/dashboard" && (
            <>
              <span className="shrink-0 text-border">/</span>
              <h1 data-tour="page-title" className="min-w-0 truncate text-sm font-semibold text-ink sm:text-base">
                {title}
              </h1>
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          <GlobalSearch />
          <span className="hidden items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-warning md:flex">
            <Info className="h-3.5 w-3.5" /> Demo environment — sample data only
          </span>
          <ThemeToggle />
          <SettingsButton />
          <NotificationsBell />
          <ProfileMenu />
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64">
            <Sidebar onNavigate={() => setOpen(false)} />
            <button
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-md bg-white/10 text-white"
              onClick={() => setOpen(false)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
