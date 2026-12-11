"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  Clock,
  ScrollText,
  ShieldCheck,
  Inbox,
  ListChecks,
  LifeBuoy,
  Ticket,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSession } from "@/components/dashboard/SessionContext";

const nav = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard },
  { label: "Businesses", href: "/admin/businesses", icon: Building2 },
  { label: "Support Tickets", href: "/admin/tickets", icon: Ticket },
  { label: "Temporary Access", href: "/admin/temporary-access", icon: Clock },
  { label: "Support Sessions", href: "/admin/support", icon: LifeBuoy },
  { label: "Audit Logs", href: "/admin/audit-logs", icon: ScrollText },
  { label: "Leads", href: "/admin/leads", icon: Inbox },
  { label: "Feature Tracker", href: "/admin/feature-tracker", icon: ListChecks },
];

export function AdminSidebar({ className }: { className?: string }) {
  const pathname = usePathname();
  const session = useSession();
  const items =
    session.platformAdminRole === "SUPER_ADMIN"
      ? [...nav, { label: "Admins", href: "/admin/admins", icon: ShieldCheck }]
      : nav;

  return (
    <aside className={cn("flex h-full w-64 shrink-0 flex-col border-r border-border bg-navy text-white", className)}>
      <div className="flex items-center gap-2 px-5 py-5 font-bold">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-sm text-navy">DP</span>
        <span className="text-lg tracking-tight">Super Admin</span>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2 scrollbar-thin">
        {items.map((item) => {
          const active = item.href === "/admin" ? pathname === item.href : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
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
    </aside>
  );
}
