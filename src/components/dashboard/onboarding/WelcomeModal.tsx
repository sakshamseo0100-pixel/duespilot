"use client";

import { Clock, Compass } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useOnboarding } from "./OnboardingContext";

// Section 2 of the onboarding spec: shown once, the first time a user ever
// reaches the dashboard (server-tracked via user_onboarding.status —
// never shown again once they've started, skipped or completed the tour).
export function WelcomeModal() {
  const { welcomeOpen, startTour, skipFromWelcome } = useOnboarding();

  return (
    <Modal open={welcomeOpen} onClose={skipFromWelcome} title="">
      <div className="-m-5 overflow-hidden rounded-2xl">
        <div className="bg-gradient-to-br from-blue to-indigo-600 px-6 pb-8 pt-8 text-center text-white">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-base font-bold text-navy shadow-sm">
            DP
          </div>
          <h3 className="mt-4 text-xl font-semibold">Welcome to DuesPilot! 👋</h3>
        </div>

        <div className="space-y-5 px-6 py-6">
          <p className="text-sm leading-relaxed text-ink-soft">
            Your receivables management workspace is ready. Let&rsquo;s take a quick tour to help you understand
            how DuesPilot works and how you can manage your customers, invoices and payment follow-ups more
            efficiently.
          </p>

          <div className="flex items-center gap-2 rounded-xl bg-bg px-4 py-3 text-sm text-ink-soft">
            <Clock className="h-4 w-4 shrink-0 text-blue" />
            Takes about 2&ndash;3 minutes &middot; 12 quick stops
          </div>

          <div className="space-y-2">
            <Button className="w-full" onClick={startTour}>
              <Compass className="h-4 w-4" /> Start Tour
            </Button>
            <button
              onClick={skipFromWelcome}
              className="w-full rounded-lg py-2 text-sm font-medium text-ink-soft hover:text-ink"
            >
              Skip for Now
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
