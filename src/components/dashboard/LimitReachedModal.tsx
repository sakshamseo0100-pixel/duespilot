"use client";

import { Sparkles } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api-client";

// Shown whenever a create-customer / create-invoice / AI-ask call comes
// back with the structured plan-limit response from src/lib/api-helpers.ts
// (HTTP 402, code: "LIMIT_EXCEEDED") or the AI-access response (HTTP 403,
// code: "AI_NOT_ON_PLAN" | "AI_ALLOWANCE_EXCEEDED"). Renders nothing (and
// the caller should just show the plain error text instead) for any other
// kind of error — this is specifically the upgrade nudge, not a general
// error dialog.
export function isLimitOrAiError(err: unknown): err is ApiError {
  if (!(err instanceof ApiError)) return false;
  const code = err.body?.code;
  return (
    code === "LIMIT_EXCEEDED" ||
    code === "AI_NOT_ON_PLAN" ||
    code === "AI_ALLOWANCE_EXCEEDED" ||
    code === "FEATURE_NOT_AVAILABLE"
  );
}

export function LimitReachedModal({ error, onClose }: { error: ApiError | null; onClose: () => void }) {
  if (!error) return null;
  const code = error.body?.code as string | undefined;

  if (code === "LIMIT_EXCEEDED") {
    const resource = error.body?.resource as string | undefined;
    const limit = error.body?.limit as number | undefined;
    const current = error.body?.current as number | undefined;
    const suggestedPlanName = error.body?.suggestedPlanName as string | null | undefined;

    return (
      <Modal open onClose={onClose} title="">
        <div className="-m-5 overflow-hidden rounded-2xl">
          <div className="bg-gradient-to-br from-blue to-indigo-600 px-6 pb-6 pt-7 text-center text-white">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white/15">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-lg font-semibold">Plan limit reached</h3>
          </div>
          <div className="space-y-4 px-6 py-6">
            <p className="text-sm text-ink">{error.message}</p>
            {limit !== undefined && current !== undefined && (
              <div className="rounded-xl bg-bg p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-ink-soft capitalize">{resource}</span>
                  <span className="font-semibold text-ink">
                    {current} / {limit}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-border">
                  <div className="h-full rounded-full bg-error" style={{ width: "100%" }} />
                </div>
              </div>
            )}
            {suggestedPlanName && (
              <p className="text-sm text-ink-soft">
                Upgrade to <strong className="text-ink">{suggestedPlanName}</strong> to raise this
                limit and unlock more features.
              </p>
            )}
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={onClose}>
                Not now
              </Button>
              <Button href="/dashboard/billing" size="sm">
                Upgrade Plan
              </Button>
              <Button href="/pricing" variant="ghost" size="sm">
                View Pricing
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    );
  }

  if (code === "FEATURE_NOT_AVAILABLE") {
    const requiredPlanName = error.body?.requiredPlanName as string | undefined;
    return (
      <Modal open onClose={onClose} title="Upgrade to unlock this">
        <div className="space-y-4">
          <p className="text-sm text-ink">{error.message}</p>
          {requiredPlanName && (
            <p className="text-sm text-ink-soft">
              Available from the <strong className="text-ink">{requiredPlanName}</strong> plan.
            </p>
          )}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Not now
            </Button>
            <Button href="/dashboard/billing" size="sm">
              Upgrade Plan
            </Button>
            <Button href="/pricing" variant="ghost" size="sm">
              View Pricing
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  // AI access errors: a smaller, less disruptive inline-style card inside
  // the same Modal shell, since this fires from the Ask AI panel rather
  // than a full-page create flow.
  return (
    <Modal open onClose={onClose} title="AI insights">
      <div className="space-y-4">
        <p className="text-sm text-ink">{error.message}</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button href="/dashboard/billing" size="sm">
            Upgrade Plan
          </Button>
        </div>
      </div>
    </Modal>
  );
}
