"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { TreePine, Sparkles, X } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { getFestiveSeason, FESTIVE_GREETING } from "@/lib/festive";

// A thin, dismissible seasonal strip above the public site header. Shows
// only during the configured Christmas / New Year window (src/lib/festive)
// and only on public marketing pages — never inside the dashboard or admin,
// which have their own, separate festive touches. Dismissing it only hides
// it for this page view; it isn't trying to be sticky or naggy, just a
// quiet seasonal note that goes away on its own once the window passes.
export function FestiveBanner() {
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState(false);
  const season = getFestiveSeason();

  if (!season || dismissed) return null;
  if (
    pathname?.startsWith("/dashboard") ||
    pathname?.startsWith("/admin") ||
    pathname?.startsWith("/p/") ||
    pathname?.startsWith("/login") ||
    pathname?.startsWith("/forgot-password")
  ) {
    return null;
  }

  const Icon = season === "christmas" ? TreePine : Sparkles;

  return (
    <div className="relative border-b border-festive-gold/30 bg-gradient-to-r from-navy to-navy-dark text-white">
      <Container className="flex items-center justify-center gap-2.5 py-2 pr-9 text-center sm:pr-0">
        <Icon className="h-3.5 w-3.5 shrink-0 text-festive-gold" aria-hidden />
        <p className="text-xs font-medium leading-snug sm:text-sm">{FESTIVE_GREETING}</p>
      </Container>
      <button
        onClick={() => setDismissed(true)}
        aria-label="Dismiss seasonal message"
        className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
