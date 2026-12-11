"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { TOUR_STEPS } from "./steps";

type OnboardingStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "SKIPPED";

type OnboardingState = {
  status: OnboardingStatus;
  currentStep: number;
  dismissedTips: string[];
  timesCompleted: number;
};

type OnboardingContextValue = {
  loading: boolean;
  /** True while this whole feature is switched off for the current viewer
   * (a platform admin inside a support session) — FeatureTip checks this
   * directly so tips never appear in that case either. */
  disabled: boolean;
  status: OnboardingStatus;
  /** Welcome modal (Section 2) should be open. */
  welcomeOpen: boolean;
  /** The spotlight tour (Section 3) should be open. */
  tourOpen: boolean;
  currentStep: number;
  dismissedTips: string[];
  timesCompleted: number;
  startTour: () => void;
  skipFromWelcome: () => void;
  nextStep: () => void;
  previousStep: () => void;
  skipTour: () => void;
  completeTour: () => void;
  /** "Take a Product Tour" from Help & Support / Settings. */
  restartTour: () => void;
  dismissTip: (tip: string) => void;
  isTipDismissed: (tip: string) => boolean;
};

const Ctx = createContext<OnboardingContextValue | null>(null);

export function OnboardingProvider({
  children,
  disabled = false,
}: {
  children: React.ReactNode;
  /** True while a platform admin is viewing via a support session — the
   * tour is about a real customer's own first-time experience, never that. */
  disabled?: boolean;
}) {
  const [loading, setLoading] = useState(!disabled);
  const [status, setStatus] = useState<OnboardingStatus>("NOT_STARTED");
  const [currentStep, setCurrentStep] = useState(0);
  const [dismissedTips, setDismissedTips] = useState<string[]>([]);
  const [timesCompleted, setTimesCompleted] = useState(0);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  useEffect(() => {
    // Nothing to fetch when disabled — `loading` was already initialized to
    // false in that case (useState(!disabled) above), so there's no state
    // to set here synchronously.
    if (disabled) return;
    api
      .get<OnboardingState>("/api/onboarding")
      .then((s) => {
        setStatus(s.status);
        setCurrentStep(s.currentStep);
        setDismissedTips(s.dismissedTips);
        setTimesCompleted(s.timesCompleted);
        if (s.status === "NOT_STARTED") setWelcomeOpen(true);
        else if (s.status === "IN_PROGRESS") {
          // An in-progress tour (refreshed mid-tour, or picked up on a
          // second device) resumes directly on the overlay at the step it
          // left off on, rather than showing the welcome popup again.
          setTourOpen(true);
        }
      })
      .catch(() => {
        // If this fails (e.g. a brand-new deploy before migrations caught
        // up), the tour simply never appears — never block the dashboard
        // itself on this.
      })
      .finally(() => setLoading(false));
  }, [disabled]);

  const startTour = useCallback(() => {
    setWelcomeOpen(false);
    setCurrentStep(0);
    setStatus("IN_PROGRESS");
    setTourOpen(true);
    api.patch("/api/onboarding", { action: "start" }).catch(() => {});
  }, []);

  const skipFromWelcome = useCallback(() => {
    setWelcomeOpen(false);
    setStatus("SKIPPED");
    api.patch("/api/onboarding", { action: "skip" }).catch(() => {});
  }, []);

  const nextStep = useCallback(() => {
    setCurrentStep((prev) => {
      const next = prev + 1;
      if (next >= TOUR_STEPS.length) {
        setTourOpen(false);
        setStatus("COMPLETED");
        setTimesCompleted((n) => n + 1);
        api.patch("/api/onboarding", { action: "complete" }).catch(() => {});
        return prev;
      }
      api.patch("/api/onboarding", { action: "progress", step: next }).catch(() => {});
      return next;
    });
  }, []);

  const previousStep = useCallback(() => {
    setCurrentStep((prev) => {
      const next = Math.max(0, prev - 1);
      api.patch("/api/onboarding", { action: "progress", step: next }).catch(() => {});
      return next;
    });
  }, []);

  const skipTour = useCallback(() => {
    setTourOpen(false);
    setStatus("SKIPPED");
    api.patch("/api/onboarding", { action: "skip" }).catch(() => {});
  }, []);

  const completeTour = useCallback(() => {
    setTourOpen(false);
    setStatus("COMPLETED");
    setTimesCompleted((n) => n + 1);
    api.patch("/api/onboarding", { action: "complete" }).catch(() => {});
  }, []);

  const restartTour = useCallback(() => {
    setCurrentStep(0);
    setStatus("IN_PROGRESS");
    setTourOpen(true);
    api.patch("/api/onboarding", { action: "restart" }).catch(() => {});
  }, []);

  const dismissTip = useCallback((tip: string) => {
    setDismissedTips((prev) => (prev.includes(tip) ? prev : [...prev, tip]));
    api.post("/api/onboarding/tips", { tip }).catch(() => {});
  }, []);

  const isTipDismissed = useCallback((tip: string) => dismissedTips.includes(tip), [dismissedTips]);

  return (
    <Ctx.Provider
      value={{
        loading,
        disabled,
        status,
        welcomeOpen,
        tourOpen,
        currentStep,
        dismissedTips,
        timesCompleted,
        startTour,
        skipFromWelcome,
        nextStep,
        previousStep,
        skipTour,
        completeTour,
        restartTour,
        dismissTip,
        isTipDismissed,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useOnboarding must be used within OnboardingProvider");
  return ctx;
}
