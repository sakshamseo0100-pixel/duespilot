import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import {
  getOnboardingState,
  startTour,
  restartTour,
  setTourStep,
  completeTour,
  skipTour,
} from "@/lib/onboarding";

// Current onboarding state for the signed-in user — the dashboard layout
// calls this once on load to decide whether to auto-launch the welcome
// popup (status === "NOT_STARTED"), and the tour engine uses it to resume
// an in-progress tour at the right step.
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const state = await getOnboardingState(user.id, user.organizationId);
    return NextResponse.json(state);
  } catch (err) {
    return errorResponse(err);
  }
}

const ACTIONS = ["start", "restart", "progress", "complete", "skip"] as const;
type Action = (typeof ACTIONS)[number];

// Every state change the tour engine makes — starting, stepping forward or
// back, completing, skipping, or restarting from Help & Support — goes
// through this one endpoint with an `action` field, so there is exactly one
// place that writes to user_onboarding.
export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const body = await req.json();
    const action = String(body.action ?? "") as Action;
    if (!ACTIONS.includes(action)) {
      throw new ValidationError(`action must be one of: ${ACTIONS.join(", ")}`);
    }

    let state;
    switch (action) {
      case "start":
        state = await startTour(user.id, user.organizationId);
        break;
      case "restart":
        state = await restartTour(user.id, user.organizationId);
        await audit({
          organizationId: user.organizationId,
          userId: user.id,
          action: "onboarding.restart",
          entityType: "user_onboarding",
        });
        break;
      case "progress": {
        const step = Number(body.step);
        if (!Number.isFinite(step) || step < 0) {
          throw new ValidationError("step must be a non-negative number.");
        }
        state = await setTourStep(user.id, step);
        break;
      }
      case "complete":
        state = await completeTour(user.id);
        await audit({
          organizationId: user.organizationId,
          userId: user.id,
          action: "onboarding.complete",
          entityType: "user_onboarding",
        });
        break;
      case "skip":
        state = await skipTour(user.id);
        await audit({
          organizationId: user.organizationId,
          userId: user.id,
          action: "onboarding.skip",
          entityType: "user_onboarding",
        });
        break;
    }

    return NextResponse.json(state);
  } catch (err) {
    return errorResponse(err);
  }
}
