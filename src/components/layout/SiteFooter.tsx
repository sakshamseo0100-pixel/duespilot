"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Container } from "@/components/ui/Container";
import { Mail, Phone, MapPin } from "lucide-react";

const columns = [
  {
    title: "Platform",
    links: [
      { label: "Invoice Management", href: "/platform#invoice-management" },
      { label: "Payment Reminders", href: "/platform#reminders" },
      { label: "Reconciliation", href: "/platform#reconciliation" },
      { label: "Receivables Analytics", href: "/platform#analytics" },
      { label: "Dispute Management", href: "/platform#disputes" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About Us", href: "/about" },
      { label: "How It Works", href: "/how-it-works" },
      { label: "Managed Services", href: "/managed-services" },
      { label: "Pricing", href: "/pricing" },
      { label: "Resources", href: "/resources" },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    title: "Solutions",
    links: [
      { label: "Manufacturers", href: "/solutions/manufacturers" },
      { label: "Distributors", href: "/solutions/distributors" },
      { label: "Wholesalers", href: "/solutions/wholesalers" },
      { label: "Industrial Suppliers", href: "/solutions/industrial-suppliers" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy Policy", href: "/legal/privacy-policy" },
      { label: "Terms of Service", href: "/legal/terms-of-service" },
      { label: "Data Retention Policy", href: "/legal/data-retention" },
    ],
  },
];

export function SiteFooter() {
  const pathname = usePathname();
  if (pathname?.startsWith("/dashboard") || pathname?.startsWith("/p/") || pathname?.startsWith("/login") || pathname?.startsWith("/forgot-password")) {
    return null;
  }

  return (
    <footer className="mt-auto border-t border-border bg-navy text-white">
      <Container className="py-14">
        <div className="grid grid-cols-2 gap-10 sm:grid-cols-3 lg:grid-cols-6">
          <div className="col-span-2 lg:col-span-2">
            <Link href="/" className="flex items-center gap-2 font-bold">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-sm text-navy">
                DP
              </span>
              <span className="text-lg tracking-tight">DuesPilot</span>
            </Link>
            <p className="mt-4 max-w-xs text-sm text-white/60">
              Receivables management and operations platform for Indian MSMEs — manufacturers,
              distributors and B2B wholesalers across Delhi NCR.
            </p>
            <div className="mt-5 space-y-2 text-sm text-white/70">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0" />
                <span>Ghaziabad &amp; Noida, Delhi NCR, India</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0" />
                <span>hello@duespilot.in</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0" />
                <span>+91 00000 00000 (placeholder)</span>
              </div>
            </div>
          </div>
          {columns.map((col) => (
            <div key={col.title}>
              <h4 className="text-sm font-semibold text-white">{col.title}</h4>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-sm text-white/60 hover:text-white">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; {new Date().getFullYear()} DuesPilot. All rights reserved.</p>
          <p className="max-w-2xl">
            DuesPilot is a receivables management and operations platform. It is not a bank, lending
            institution, payment gateway or debt collection agency, and does not guarantee payment
            recovery.
          </p>
        </div>
      </Container>
    </footer>
  );
}
