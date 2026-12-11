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
  Settings,
  ExternalLink,
  ListOrdered,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSession } from "@/components/dashboard/SessionContext";

const nav = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Invoices", href: "/dashboard/invoices", icon: FileText },
  { label: "Customers", href: "/dashboard/customers", icon: Users },
  { label: "Collections Worklist", href: "/dashboard/collections", icon: ListOrdered },
  { label: "Payment Follow-ups", href: "/dashboard/followups", icon: BellRing },
  { label: "Reminders", href: "/dashboard/reminders", icon: Mail },
  { label: "Reconciliation", href: "/dashboard/reconciliation", icon: RefreshCcw },
  { label: "Disputes", href: "/dashboard/disputes", icon: ShieldAlert },
  { label: "Reports", href: "/dashboard/reports", icon: FileBarChart },
  { label: "Team & Users", href: "/dashboard/team", icon: UsersRound },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
];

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
          // Plan & Billing now lives inside Settings rather than its own nav
          // item, so /dashboard/billing should still highlight "Settings".
          const active =
            item.href === "/dashboard"
              ? pathname === item.href
              : pathname?.startsWith(item.href) || (item.href === "/dashboard/settings" && pathname?.startsWith("/dashboard/billing"));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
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
      <div className="border-t border-white/10 p-3">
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
