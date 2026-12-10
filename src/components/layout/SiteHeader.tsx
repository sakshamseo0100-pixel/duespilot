"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { cn } from "@/lib/utils";

const nav = [
  { label: "Home", href: "/" },
  { label: "Platform", href: "/platform" },
  {
    label: "Solutions",
    href: "/solutions",
    children: [
      { label: "Manufacturers", href: "/solutions/manufacturers" },
      { label: "Industrial Distributors", href: "/solutions/distributors" },
      { label: "Wholesalers", href: "/solutions/wholesalers" },
      { label: "Industrial Suppliers", href: "/solutions/industrial-suppliers" },
    ],
  },
  { label: "How It Works", href: "/how-it-works" },
  { label: "Managed Services", href: "/managed-services" },
  { label: "Pricing", href: "/pricing" },
  { label: "Resources", href: "/resources" },
  { label: "About", href: "/about" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [solutionsOpen, setSolutionsOpen] = useState(false);
  const pathname = usePathname();

  if (pathname?.startsWith("/dashboard") || pathname?.startsWith("/login") || pathname?.startsWith("/forgot-password")) {
    return null;
  }

  return (
    <header className="sticky top-0 z-50 border-b border-border/80 bg-white/90 backdrop-blur-sm">
      <Container className="flex h-16 items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-bold text-navy">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy text-sm text-white">
            DP
          </span>
          <span className="text-lg tracking-tight">DuesPilot</span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {nav.map((item) =>
            item.children ? (
              <div
                key={item.href}
                className="relative"
                onMouseEnter={() => setSolutionsOpen(true)}
                onMouseLeave={() => setSolutionsOpen(false)}
              >
                <button
                  className={cn(
                    "flex items-center gap-1 rounded-md px-3 py-2 text-sm font-medium text-ink-soft hover:bg-bg hover:text-navy",
                    pathname?.startsWith(item.href) && "text-navy"
                  )}
                >
                  {item.label}
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {solutionsOpen && (
                  <div className="absolute left-0 top-full w-64 rounded-xl border border-border bg-white p-2 shadow-lg shadow-navy/5">
                    {item.children.map((c) => (
                      <Link
                        key={c.href}
                        href={c.href}
                        className="block rounded-lg px-3 py-2 text-sm text-ink-soft hover:bg-bg hover:text-navy"
                      >
                        {c.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-md px-3 py-2 text-sm font-medium text-ink-soft hover:bg-bg hover:text-navy",
                  pathname === item.href && "text-navy"
                )}
              >
                {item.label}
              </Link>
            )
          )}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <Button href="/login" variant="ghost" size="sm">
            Login
          </Button>
          <Button href="/contact" variant="primary" size="sm">
            Book a Free Demo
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
        <div className="border-t border-border bg-white px-5 py-4 lg:hidden">
          <div className="flex flex-col gap-1">
            {nav.map((item) => (
              <div key={item.href}>
                <Link
                  href={item.href}
                  className="block rounded-md px-3 py-2 text-sm font-medium text-ink hover:bg-bg"
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </Link>
                {item.children && (
                  <div className="ml-3 flex flex-col border-l border-border pl-3">
                    {item.children.map((c) => (
                      <Link
                        key={c.href}
                        href={c.href}
                        className="block rounded-md px-3 py-1.5 text-sm text-ink-soft hover:bg-bg"
                        onClick={() => setOpen(false)}
                      >
                        {c.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
              <Button href="/login" variant="outline" size="md" className="w-full">
                Login
              </Button>
              <Button href="/contact" variant="primary" size="md" className="w-full">
                Book a Free Demo
              </Button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
