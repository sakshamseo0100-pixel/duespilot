"use client";

import { TreePine, Sparkles } from "lucide-react";
import { getFestiveSeason, FESTIVE_COPY } from "@/lib/festive";

// The homepage ("/") is statically prerendered for performance, so a plain
// server-evaluated getFestiveSeason() call there would get baked into the
// build and never update again — the whole point of src/lib/festive is
// that no redeploy is needed as the season starts or ends. Making this a
// small client component means it's evaluated fresh in the browser on
// every page load instead, same as FestiveBanner.
export function FestiveCtaBadge() {
  const season = getFestiveSeason();
  if (!season) return null;

  const Icon = season === "christmas" ? TreePine : Sparkles;

  return (
    <span className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-festive-gold/40 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-festive-gold">
      <Icon className="h-3.5 w-3.5" />
      {FESTIVE_COPY[season].short}
    </span>
  );
}
