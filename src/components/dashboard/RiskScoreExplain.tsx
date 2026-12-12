"use client";

import { useState } from "react";
import { Info, X } from "lucide-react";
import type { RiskFactor, RiskTier } from "@/lib/api-client";

const TIER_COLOR: Record<RiskTier, string> = {
  LOW: "bg-success",
  MEDIUM: "bg-warning",
  HIGH: "bg-error",
};

const TIER_SENTENCE: Record<RiskTier, string> = {
  LOW: "Pays reliably — routine reminders are enough.",
  MEDIUM: "Slipping — worth a call before it ages further.",
  HIGH: "Needs chasing directly, not just reminders.",
};

/**
 * The risk score with its working shown.
 *
 * Owners told us plainly they will not act on a number they cannot explain
 * to the customer's face ("I can't justify a 72 to a party I've traded with
 * for 15 years"). So every factor is listed with the points it contributed,
 * the maximum it could contribute, and a plain sentence they can repeat out
 * loud. Factors that contribute nothing stay visible, greyed — seeing
 * "broken promises: none" is as useful as seeing a penalty.
 */
export function RiskScoreExplain({
  score,
  tier,
  factors,
}: {
  score: number;
  tier: RiskTier;
  factors: RiskFactor[];
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm text-ink-soft">
          <span className="text-2xl font-bold text-ink">{score}</span>
          <span className="text-ink-soft">/100</span>
        </p>
        <p className="text-xs text-ink-soft">{TIER_SENTENCE[tier]}</p>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-bg">
        <div className={`h-full rounded-full ${TIER_COLOR[tier]}`} style={{ width: `${score}%` }} />
      </div>

      <div className="space-y-2 pt-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">How this adds up</p>
        {factors.map((f) => (
          <div key={f.key} className={f.clean ? "opacity-60" : ""}>
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="font-medium text-ink">{f.label}</span>
              <span className={`shrink-0 font-mono ${f.clean ? "text-ink-soft" : "text-ink"}`}>
                {f.clean ? "0" : `+${f.points}`}
                <span className="text-ink-soft"> / {f.maxPoints}</span>
              </span>
            </div>
            <p className="text-xs text-ink-soft">{f.detail}</p>
          </div>
        ))}
        <p className="border-t border-border pt-2 text-xs text-ink-soft">
          Nothing here is a prediction or a black box — it is these five counts from your own
          invoices, payments and follow-ups, added up.
        </p>
      </div>
    </div>
  );
}

/** Compact "why?" button + popover, for list rows where space is tight. */
export function RiskScorePopover({
  score,
  tier,
  factors,
  customerName,
}: {
  score: number;
  tier: RiskTier;
  factors: RiskFactor[];
  customerName: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label={`Why is ${customerName} scored ${score}?`}
        title="Why this score?"
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-soft hover:bg-bg hover:text-ink"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-surface p-5 shadow-lg"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-ink">{customerName}</h3>
                <p className="text-xs text-ink-soft">Why this risk score</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="text-ink-soft hover:text-ink">
                <X className="h-4 w-4" />
              </button>
            </div>
            <RiskScoreExplain score={score} tier={tier} factors={factors} />
          </div>
        </div>
      )}
    </>
  );
}
