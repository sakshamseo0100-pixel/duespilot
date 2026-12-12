"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { usePathname } from "next/navigation";
import {
  Menu,
  X,
  ChevronDown,
  User,
  ArrowRight,
  LayoutGrid,
  FileText,
  BellRing,
  RefreshCcw,
  BarChart3,
  Headset,
  Newspaper,
  BookOpen,
  BookMarked,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { cn } from "@/lib/utils";

type DropdownItem = {
  label: string;
  href: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
};

const solutionsDropdown: DropdownItem[] = [
  { label: "Platform Overview", href: "/platform", description: "All six connected receivables modules", icon: LayoutGrid },
  { label: "Invoice Management", href: "/platform#invoice-management", description: "Organise every invoice in one place", icon: FileText },
  { label: "Payment Follow-ups", href: "/platform#reminders", description: "Structured reminders, not ad-hoc calls", icon: BellRing },
  { label: "Payment Reconciliation", href: "/platform#reconciliation", description: "Know what's outstanding, invoice by invoice", icon: RefreshCcw },
  { label: "Receivables Analytics", href: "/platform#analytics", description: "Management reporting, no spreadsheets", icon: BarChart3 },
  { label: "Receivables Operations", href: "/managed-services", description: "An extended team for your receivables ops", icon: Headset },
];

const resourcesDropdown: DropdownItem[] = [
  { label: "Blogs", href: "/resources", description: "Practical articles on receivables & cash flow", icon: Newspaper },
  { label: "Guides", href: "/resources/guides", description: "Step-by-step playbooks — coming soon", icon: BookOpen },
  { label: "Glossary", href: "/resources/glossary", description: "Key receivables & finance terms — coming soon", icon: BookMarked },
];

type NavItem =
  | { label: string; href: string; dropdown?: undefined }
  | { label: string; href: null; dropdown: DropdownItem[] };

const mainNav: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Solutions", href: null, dropdown: solutionsDropdown },
  { label: "Resources", href: null, dropdown: resourcesDropdown },
  { label: "Pricing", href: "/pricing" },
];

function isItemActive(pathname: string | null, item: NavItem) {
  if (!pathname) return false;
  if (item.href !== null) return item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
  return item.dropdown.some((d) => pathname.startsWith(d.href.split("#")[0]));
}

function NavMenu({ label, items, active }: { label: string; items: DropdownItem[]; active: boolean }) {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  function openNow() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(true);
  }
  function closeSoon(delay = 150) {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), delay);
  }

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    function onClickOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [open]);

  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  return (
    <div ref={wrapperRef} className="relative" onMouseEnter={openNow} onMouseLeave={() => closeSoon()}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex items-center gap-1 rounded-md px-3 py-2 text-[15px] font-medium text-ink-soft transition-colors duration-150 hover:bg-blue-light/60 hover:text-blue",
          active && "text-blue"
        )}
      >
        {label}
        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-150", open && "rotate-180")} />
      </button>

      {open && (
        <div
          role="menu"
          className="animate-dropdown absolute left-1/2 top-full z-50 mt-2 w-[21rem] -translate-x-1/2 rounded-2xl border border-border bg-white p-2 shadow-xl shadow-navy/10"
        >
          {items.map((d) => (
            <Link
              key={d.href}
              href={d.href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors duration-150 hover:bg-blue-light/60"
            >
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-light text-blue">
                <d.icon className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-navy">{d.label}</span>
                <span className="block text-xs text-ink-soft">{d.description}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [mobileSolutionsOpen, setMobileSolutionsOpen] = useState(false);
  const [mobileResourcesOpen, setMobileResourcesOpen] = useState(false);
  const pathname = usePathname();

  if (pathname?.startsWith("/dashboard") || pathname?.startsWith("/admin") || pathname?.startsWith("/p/") || pathname?.startsWith("/login") || pathname?.startsWith("/forgot-password")) {
    return null;
  }

  return (
    <header className="sticky top-0 z-50 border-b border-border/80 bg-white shadow-sm shadow-navy/[0.02] backdrop-blur-sm">
      <Container className="flex h-[72px] items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-bold text-navy">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy text-sm text-white">
            DP
          </span>
          <span className="text-lg tracking-tight">DuesPilot</span>
        </Link>

        <nav className="hidden items-center gap-0.5 lg:flex">
          {mainNav.map((item) =>
            item.dropdown ? (
              <NavMenu key={item.label} label={item.label} items={item.dropdown} active={isItemActive(pathname, item)} />
            ) : (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-md px-3 py-2 text-[15px] font-medium text-ink-soft transition-colors duration-150 hover:bg-blue-light/60 hover:text-blue",
                  isItemActive(pathname, item) && "text-blue"
                )}
              >
                {item.label}
              </Link>
            )
          )}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <Link
            href="/login"
            className="flex items-center gap-1.5 rounded-md px-2 py-2 text-[15px] font-medium text-ink transition-colors duration-150 hover:text-blue"
          >
            <User className="h-4 w-4" />
            Login
          </Link>
          <Button
            href="/contact"
            variant="primary"
            className="h-11 rounded-xl px-5 shadow-md shadow-blue/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue/30"
          >
            Book a Free Demo <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <button
          className="flex h-9 w-9 items-center justify-center rounded-md text-navy lg:hidden"
          onClick={() => setOpen((o) => !o)}
          aria-label="Toggle menu"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </Container>

      {open && (
        <div className="max-h-[calc(100vh-72px)] overflow-y-auto border-t border-border bg-white px-5 py-4 lg:hidden">
          <div className="flex flex-col gap-1">
            <Link href="/" className="block rounded-md px-3 py-2 text-sm font-medium text-ink hover:bg-bg" onClick={() => setOpen(false)}>
              Home
            </Link>
            <Link href="/about" className="block rounded-md px-3 py-2 text-sm font-medium text-ink hover:bg-bg" onClick={() => setOpen(false)}>
              About
            </Link>

            <div>
              <button
                className="flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium text-ink hover:bg-bg"
                onClick={() => setMobileSolutionsOpen((o) => !o)}
                aria-expanded={mobileSolutionsOpen}
              >
                Solutions
                <ChevronDown className={cn("h-4 w-4 transition-transform", mobileSolutionsOpen && "rotate-180")} />
              </button>
              {mobileSolutionsOpen && (
                <div className="ml-3 flex flex-col gap-0.5 border-l border-border pl-3">
                  {solutionsDropdown.map((d) => (
                    <Link
                      key={d.href}
                      href={d.href}
                      className="flex items-center gap-2 rounded-md px-3 py-1.5 text-sm text-ink-soft hover:bg-bg"
                      onClick={() => setOpen(false)}
                    >
                      <d.icon className="h-3.5 w-3.5 shrink-0" />
                      {d.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div>
              <button
                className="flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium text-ink hover:bg-bg"
                onClick={() => setMobileResourcesOpen((o) => !o)}
                aria-expanded={mobileResourcesOpen}
              >
                Resources
                <ChevronDown className={cn("h-4 w-4 transition-transform", mobileResourcesOpen && "rotate-180")} />
              </button>
              {mobileResourcesOpen && (
                <div className="ml-3 flex flex-col gap-0.5 border-l border-border pl-3">
                  {resourcesDropdown.map((d) => (
                    <Link
                      key={d.href}
                      href={d.href}
                      className="flex items-center gap-2 rounded-md px-3 py-1.5 text-sm text-ink-soft hover:bg-bg"
                      onClick={() => setOpen(false)}
                    >
                      <d.icon className="h-3.5 w-3.5 shrink-0" />
                      {d.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <Link href="/pricing" className="block rounded-md px-3 py-2 text-sm font-medium text-ink hover:bg-bg" onClick={() => setOpen(false)}>
              Pricing
            </Link>

            <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
              <Button href="/login" variant="outline" size="md" className="w-full">
                <User className="h-4 w-4" /> Login
              </Button>
              <Button href="/contact" variant="primary" size="md" className="w-full">
                Book a Free Demo <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
