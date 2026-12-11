"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useOnboarding } from "./OnboardingContext";
import { TOUR_STEPS } from "./steps";

type Rect = { top: number; left: number; width: number; height: number };

const HOLE_PADDING = 8;
const DESKTOP_QUERY = "(min-width: 1024px)"; // matches Tailwind's `lg` breakpoint used by Sidebar

function resolveRect(selector: string): Rect | null {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null; // display:none (e.g. hidden mobile sidebar)
  return {
    top: r.top - HOLE_PADDING,
    left: r.left - HOLE_PADDING,
    width: r.width + HOLE_PADDING * 2,
    height: r.height + HOLE_PADDING * 2,
  };
}

export function TourOverlay() {
  const { tourOpen, currentStep, nextStep, previousStep, skipTour } = useOnboarding();
  const router = useRouter();
  const pathname = usePathname();
  const [rect, setRect] = useState<Rect | null>(null);
  const [ready, setReady] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | undefined>(undefined);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const step = TOUR_STEPS[currentStep];

  // Navigate to the step's route the moment it becomes active. The
  // "not ready yet" reset is deferred into a timeout callback (rather than
  // called synchronously here) purely to satisfy the no-setState-in-effect-
  // body rule — it still runs essentially immediately, well before the
  // second effect below can resolve the new step's target.
  useEffect(() => {
    if (!tourOpen || !step) return;
    const t = setTimeout(() => setReady(false), 0);
    if (pathname !== step.route) {
      router.push(step.route);
    }
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourOpen, currentStep]);

  // Once we're on the right route, poll for the target element (it may not
  // exist yet — e.g. the page's own data is still loading) and keep its
  // spotlight rect in sync with scrolling/resizing/layout shifts for as
  // long as this step stays active.
  useEffect(() => {
    if (!tourOpen || !step) return;
    if (pathname !== step.route) return; // wait for the navigation above to land

    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 50; // ~5s at 100ms

    function tryResolve() {
      if (cancelled) return;
      const usesDesktop = step.target.primary && window.matchMedia(DESKTOP_QUERY).matches;
      const selector = usesDesktop ? step.target.primary! : step.target.fallback;
      let found = resolveRect(selector);
      // A desktop selector that isn't actually visible yet (e.g. a brief
      // layout shift) falls back rather than stalling the whole step.
      if (!found && usesDesktop) found = resolveRect(step.target.fallback);

      if (found) {
        setRect(found);
        setReady(true);
        const el = document.querySelector<HTMLElement>(usesDesktop ? step.target.primary! : step.target.fallback);
        el?.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
        startTracking(usesDesktop ? step.target.primary! : step.target.fallback);
        return;
      }

      attempts += 1;
      if (attempts >= maxAttempts) {
        // Element genuinely unavailable (permissions, different layout,
        // etc.) — skip this step safely rather than getting stuck.
        setReady(true);
        setRect(null);
        return;
      }
      settleTimerRef.current = setTimeout(tryResolve, 100);
    }

    function startTracking(selector: string) {
      function tick() {
        if (cancelled) return;
        const r = resolveRect(selector);
        if (r) setRect(r);
        rafRef.current = requestAnimationFrame(tick);
      }
      rafRef.current = requestAnimationFrame(tick);
    }

    tryResolve();

    return () => {
      cancelled = true;
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [tourOpen, currentStep, pathname, step]);

  // Keyboard navigation: Right/Enter = next, Left = previous, Escape = skip.
  useEffect(() => {
    if (!tourOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") skipTour();
      else if (e.key === "ArrowRight" || e.key === "Enter") nextStep();
      else if (e.key === "ArrowLeft") previousStep();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [tourOpen, nextStep, previousStep, skipTour]);

  // Move focus onto the tooltip's own heading at the start of each step, so
  // a keyboard/screen-reader user lands somewhere meaningful rather than on
  // whatever element was previously focused on the page.
  useEffect(() => {
    if (ready) tooltipRef.current?.focus();
  }, [ready, currentStep]);

  if (!tourOpen || !step) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;

  // No real target found anywhere for this step — still show the tooltip,
  // centered, rather than leaving the user looking at a dimmed screen with
  // no explanation and no way forward.
  const hole = rect ?? { top: vh / 2 - 1, left: vw / 2 - 1, width: 2, height: 2 };

  const tooltipWidth = 340;
  const tooltipHeight = 230; // estimate — only used to pick a side and clamp within the viewport
  const margin = 16;

  // Prefer whichever side (below/above the hole) has more room; clamp both
  // axes so the card always stays fully within the viewport.
  const spaceBelow = vh - (hole.top + hole.height);
  const spaceAbove = hole.top;
  const placeBelow = !rect || spaceBelow >= spaceAbove;

  let tooltipTop = rect
    ? placeBelow
      ? hole.top + hole.height + margin
      : hole.top - margin - tooltipHeight
    : vh / 2 - tooltipHeight / 2;
  tooltipTop = Math.min(Math.max(margin, tooltipTop), vh - tooltipHeight - margin);

  let tooltipLeft = rect ? hole.left + hole.width / 2 - tooltipWidth / 2 : vw / 2 - tooltipWidth / 2;
  tooltipLeft = Math.min(Math.max(margin, tooltipLeft), vw - tooltipWidth - margin);

  const bandStyle = "fixed bg-black/60 transition-[top,left,width,height] duration-200 ease-out";

  return (
    <div className="fixed inset-0 z-[200]" role="dialog" aria-modal="true" aria-label={`Product tour: ${step.title}`}>
      {/* Four bands framing the hole — only these capture clicks, so the
          real spotlighted element underneath stays fully interactive and
          the rest of the dashboard never gets a single opaque blocker. */}
      <div className={bandStyle} style={{ top: 0, left: 0, right: 0, height: Math.max(0, hole.top) }} />
      <div
        className={bandStyle}
        style={{ top: Math.max(0, hole.top + hole.height), left: 0, right: 0, bottom: 0 }}
      />
      <div
        className={bandStyle}
        style={{ top: Math.max(0, hole.top), left: 0, width: Math.max(0, hole.left), height: hole.height }}
      />
      <div
        className={bandStyle}
        style={{
          top: Math.max(0, hole.top),
          left: hole.left + hole.width,
          right: 0,
          height: hole.height,
        }}
      />

      {rect && (
        <div
          className="pointer-events-none fixed rounded-xl ring-2 ring-blue transition-[top,left,width,height] duration-200 ease-out"
          style={{ top: hole.top, left: hole.left, width: hole.width, height: hole.height }}
        />
      )}

      <div
        ref={tooltipRef}
        tabIndex={-1}
        className="fixed rounded-2xl border border-border bg-surface p-5 shadow-2xl outline-none transition-[top,left] duration-200 ease-out"
        style={{ top: tooltipTop, left: tooltipLeft, width: tooltipWidth }}
      >
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-blue">
            Step {currentStep + 1} of {TOUR_STEPS.length}
          </span>
          <button
            onClick={skipTour}
            aria-label="Skip tour"
            className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft hover:bg-bg hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 className="text-base font-bold text-ink">{step.title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{step.body}</p>

        <div className="mt-2 flex gap-1">
          {TOUR_STEPS.map((_, i) => (
            <span
              key={i}
              className={`h-1 flex-1 rounded-full ${i <= currentStep ? "bg-blue" : "bg-border"}`}
            />
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            onClick={skipTour}
            className="text-sm font-medium text-ink-soft hover:text-ink"
          >
            Skip Tour
          </button>
          <div className="flex gap-2">
            {currentStep > 0 && (
              <Button size="sm" variant="outline" onClick={previousStep} aria-label="Previous step">
                <ChevronLeft className="h-4 w-4" /> Back
              </Button>
            )}
            <Button size="sm" onClick={nextStep} aria-label={currentStep === TOUR_STEPS.length - 1 ? "Finish tour" : "Next step"}>
              {currentStep === TOUR_STEPS.length - 1 ? "Finish" : "Next"}
              {currentStep < TOUR_STEPS.length - 1 && <ChevronRight className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
