"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X, Bell, Info } from "lucide-react";
import { Sidebar } from "./Sidebar";

const TITLES: Record<string, string> = {
  "/dashboard": "Overview",
  "/dashboard/invoices": "Invoices",
  "/dashboard/customers": "Customers",
  "/dashboard/followups": "Payment Follow-ups",
  "/dashboard/reconciliation": "Reconciliation",
  "/dashboard/disputes": "Disputes",
  "/dashboard/reports": "Reports",
  "/dashboard/team": "Team & Users",
  "/dashboard/settings": "Settings",
};

export function Topbar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const title =
    TITLES[pathname ?? ""] ??
    (pathname?.startsWith("/dashboard/customers/") ? "Customer Profile" : "Dashboard");
  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-white px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            className="flex h-9 w-9 items-center justify-center rounded-md text-ink lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <h1 className="text-lg font-bold text-navy">{title}</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-warning sm:flex">
            <Info className="h-3.5 w-3.5" /> Demo environment — sample data only
          </span>
          <button className="flex h-9 w-9 items-center justify-center rounded-full bg-bg text-ink-soft">
            <Bell className="h-4 w-4" />
          </button>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue text-sm font-semibold text-white">
            SI
          </div>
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
