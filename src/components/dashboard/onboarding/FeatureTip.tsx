"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useOnboarding } from "./OnboardingContext";

// Section 7 of the onboarding spec: a small, optional, one-time callout
// next to an important action (Upload Invoice, Add Customer, Record
// Payment, Set Follow-up) — distinct from the full guided tour, subtle,
// and never shown again once dismissed (dismissal is stored server-side
// via useOnboarding, the same as the tour's own progress).
//
// Wrap the real control with it: <FeatureTip tip="add_customer" message="…">
//   <Button>...</Button>
// </FeatureTip>
export function FeatureTip({
  tip,
  message,
  side = "bottom",
  children,
}: {
  tip: string;
  message: string;
  side?: "bottom" | "top";
  children: React.ReactNode;
}) {
  const { dismissedTips, dismissTip, welcomeOpen, tourOpen, disabled } = useOnboarding();
  const dismissed = disabled || dismissedTips.includes(tip);
  // `timerFired` only ever flips inside the setTimeout callback below (never
  // synchronously in the effect body), and the main tour/welcome popup being
  // open is factored in separately when deriving `visible` — so neither
  // needs its own setState call inside the effect.
  const [timerFired, setTimerFired] = useState(false);

  useEffect(() => {
    if (dismissed || welcomeOpen || tourOpen) return;
    // A short delay so it reads as a gentle nudge once the page has
    // settled, not a popup firing the instant the page paints.
    const t = setTimeout(() => setTimerFired(true), 700);
    return () => clearTimeout(t);
  }, [dismissed, welcomeOpen, tourOpen]);

  const show = timerFired && !dismissed && !welcomeOpen && !tourOpen;

  // Once dismissed, render the plain control — no wrapper markup left
  // behind.
  if (dismissed) return <>{children}</>;

  return (
    <span
      className="relative inline-block"
      // Clicking the wrapped control (e.g. "Add Customer") is itself a
      // reason to stop nudging about it — dismissing only via the small X
      // left people seeing the same tip on every visit if they never
      // noticed it, even after already using the feature it points at.
      onClickCapture={() => { if (!dismissed) dismissTip(tip); }}
    >
      {children}
      {show && (
        <span
          role="status"
          className={`absolute z-30 w-56 rounded-lg border border-border bg-navy px-3 py-2.5 text-xs leading-relaxed text-white shadow-xl animate-dropdown ${
            side === "bottom" ? "left-0 top-[calc(100%+8px)]" : "bottom-[calc(100%+8px)] left-0"
          }`}
        >
          <button
            onClick={() => dismissTip(tip)}
            aria-label="Dismiss tip"
            className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
          <span className="block pr-5">{message}</span>
        </span>
      )}
    </span>
  );
}
