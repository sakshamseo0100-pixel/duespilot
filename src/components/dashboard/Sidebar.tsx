"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  Users,
  BellRing,
  Mail,
  RefreshCcw,
  ShieldAlert,
  FileBarChart,
  UsersRound,
  ExternalLink,
  ListOrdered,
  Sun,
  Moon,
  Settings,
  UserCircle2,
  Sparkles,
  LifeBuoy,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSession } from "@/components/dashboard/SessionContext";
import { useTheme } from "@/components/dashboard/ThemeProvider";

// data-tour values below are stable targets for the onboarding tour (see
// src/components/dashboard/onboarding/steps.ts) — never remove one without
// updating the matching step there.
const nav = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard, tour: "nav-overview" },
  { label: "Invoices", href: "/dashboard/invoices", icon: FileText, tour: "nav-invoices" },
  { label: "Customers", href: "/dashboard/customers", icon: Users, tour: "nav-customers" },
  { label: "Collections Worklist", href: "/dashboard/collections", icon: ListOrdered, tour: "nav-collections" },
  { label: "Payment Follow-ups", href: "/dashboard/followups", icon: BellRing, tour: "nav-followups" },
  { label: "Reminders", href: "/dashboard/reminders", icon: Mail, tour: "nav-reminders" },
  { label: "Reconciliation", href: "/dashboard/reconciliation", icon: RefreshCcw, tour: "nav-reconciliation" },
  { label: "Disputes", href: "/dashboard/disputes", icon: ShieldAlert, tour: "nav-disputes" },
  { label: "Reports", href: "/dashboard/reports", icon: FileBarChart, tour: "nav-reports" },
  { label: "Team & Users", href: "/dashboard/team", icon: UsersRound, tour: "nav-team" },
];

// The fixed account-management section at the very bottom of the sidebar,
// in the exact order requested: Appearance, Settings, My Profile, Upgrade
// Plan, Help & Support.
const accountNav = [
  { label: "Settings", href: "/dashboard/settings", icon: Settings, tour: "nav-settings" },
  { label: "My Profile", href: "/dashboard/profile", icon: UserCircle2, tour: "nav-profile" },
  { label: "Upgrade Plan", href: "/dashboard/billing", icon: Sparkles, tour: "nav-billing" },
  { label: "Help & Support", href: "/dashboard/support", icon: LifeBuoy, tour: "nav-support" },
];

function AppearanceRow() {
  const { theme, setTheme } = useTheme();
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-white/60">
      <span className="flex items-center gap-3">
        {theme === "dark" ? <Moon className="h-4 w-4 shrink-0" /> : <Sun className="h-4 w-4 shrink-0" />}
        Appearance
      </span>
      <div className="flex items-center rounded-full bg-white/10 p-0.5">
        <button
          type="button"
          aria-label="Light mode"
          aria-pressed={theme === "light"}
          onClick={() => setTheme("light")}
          className={cn(
            "flex h-6 w-6 items-center justify-center rounded-full transition-colors",
            theme === "light" ? "bg-white text-navy" : "text-white/50 hover:text-white"
          )}
        >
          <Sun className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Dark mode"
          aria-pressed={theme === "dark"}
          onClick={() => setTheme("dark")}
          className={cn(
            "flex h-6 w-6 items-center justify-center rounded-full transition-colors",
            theme === "dark" ? "bg-white text-navy" : "text-white/50 hover:text-white"
          )}
        >
          <Moon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function Sidebar({ className, onNavigate }: { className?: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  const session = useSession();
  // Platform admins manage every organization from the separate /admin
  // shell now, not a tab bolted onto the customer dashboard nav — see
  // src/app/admin. A small link back there is enough; it isn't shown while
  // a support session has this admin viewing as this org (the banner above
  // already covers that case).
  const items = nav;
  return (
    <aside className={cn("flex h-full w-64 shrink-0 flex-col border-r border-border bg-navy text-white", className)}>
      <Link href="/" className="flex items-center gap-2 px-5 py-5 font-bold">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-sm text-navy">DP</span>
        <span className="text-lg tracking-tight">DuesPilot</span>
      </Link>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2 scrollbar-thin">
        {items.map((item) => {
          const active = item.href === "/dashboard" ? pathname === item.href : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              data-tour={item.tour}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                active ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Fixed account-management section — always visible, never scrolls
          away with the main nav above. */}
      <div className="shrink-0 border-t border-white/10 px-3 py-2">
        <AppearanceRow />
        {accountNav.map((item) => {
          // Plan & Billing (the Upgrade Plan page) lives at /dashboard/billing.
          const active = pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              data-tour={item.tour}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                active ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </div>

      <div className="shrink-0 border-t border-white/10 p-3">
        {session.isPlatformAdmin && !session.supportSession && (
          <Link
            href="/admin"
            className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-medium text-white/60 hover:bg-white/5 hover:text-white"
          >
            <ShieldAlert className="h-3.5 w-3.5" /> Admin panel
          </Link>
        )}
        <Link
          href="/"
          className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-medium text-white/60 hover:bg-white/5 hover:text-white"
        >
          <ExternalLink className="h-3.5 w-3.5" /> Back to website
        </Link>
      </div>
    </aside>
  );
}
