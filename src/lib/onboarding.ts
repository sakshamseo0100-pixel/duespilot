// Server-side state for the first-time interactive product tour. One row
// per user (see user_onboarding in schema.ts) — every API route below reads
// and writes through here so the dashboard, the Help & Support "Take a
// Product Tour" entry point, and any future surface all see the same,
// backend-tracked state instead of relying on localStorage (which would
// break the moment someone logs in from a second device, per the feature
// spec this was built against).

import { db } from "@/db";
import { userOnboarding } from "@/db/schema";
import { eq, sql } from "drizzle-orm";

export type OnboardingState = {
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "SKIPPED";
  currentStep: number;
  dismissedTips: string[];
  timesCompleted: number;
};

function toState(row: typeof userOnboarding.$inferSelect): OnboardingState {
  return {
    status: row.status,
    currentStep: row.currentStep,
    dismissedTips: row.dismissedTips,
    timesCompleted: row.timesCompleted,
  };
}

// Reads the user's onboarding row, creating a fresh NOT_STARTED one the
// first time this is ever called for them (covers both a brand-new
// organization's first OWNER and a teammate invited into an existing one —
// neither has a row yet, so both get the same first-time treatment the
// moment they first reach the dashboard).
export async function getOnboardingState(
  userId: string,
  organizationId: string
): Promise<OnboardingState> {
  const existing = await db
    .select()
    .from(userOnboarding)
    .where(eq(userOnboarding.userId, userId))
    .limit(1);

  if (existing[0]) return toState(existing[0]);

  const [created] = await db
    .insert(userOnboarding)
    .values({ userId, organizationId })
    // Another concurrent request may have inserted the row between our
    // SELECT and this INSERT (e.g. two tabs opened at once on first login)
    // — fall back to reading it back rather than erroring.
    .onConflictDoNothing({ target: userOnboarding.userId })
    .returning();

  if (created) return toState(created);

  const rows = await db
    .select()
    .from(userOnboarding)
    .where(eq(userOnboarding.userId, userId))
    .limit(1);
  return toState(rows[0]);
}

export async function startTour(userId: string, organizationId: string): Promise<OnboardingState> {
  await getOnboardingState(userId, organizationId); // ensure a row exists
  const [row] = await db
    .update(userOnboarding)
    .set({ status: "IN_PROGRESS", currentStep: 0, startedAt: new Date(), updatedAt: new Date() })
    .where(eq(userOnboarding.userId, userId))
    .returning();
  return toState(row);
}

export async function restartTour(userId: string, organizationId: string): Promise<OnboardingState> {
  // Same as start — "Take a Product Tour" in Help & Support always begins
  // from step 1, however many times it's used.
  return startTour(userId, organizationId);
}

export async function setTourStep(userId: string, step: number): Promise<OnboardingState> {
  const [row] = await db
    .update(userOnboarding)
    .set({ currentStep: Math.max(0, step), updatedAt: new Date() })
    .where(eq(userOnboarding.userId, userId))
    .returning();
  return toState(row);
}

export async function completeTour(userId: string): Promise<OnboardingState> {
  const [row] = await db
    .update(userOnboarding)
    .set({
      status: "COMPLETED",
      completedAt: new Date(),
      timesCompleted: sql`${userOnboarding.timesCompleted} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(userOnboarding.userId, userId))
    .returning();
  return toState(row);
}

export async function skipTour(userId: string): Promise<OnboardingState> {
  const [row] = await db
    .update(userOnboarding)
    .set({ status: "SKIPPED", skippedAt: new Date(), updatedAt: new Date() })
    .where(eq(userOnboarding.userId, userId))
    .returning();
  return toState(row);
}

// Permanently dismisses a small contextual feature tip (e.g. the one-time
// "Add your invoices to start tracking receivables" bubble on the Upload
// Invoice button) so it never shows again for this user. Deduplicates
// server-side since a double-click could fire this twice.
export async function dismissTip(userId: string, organizationId: string, tip: string): Promise<string[]> {
  // Same guard as startTour: a tip can be dismissed before the user's row
  // has ever been created (e.g. the very first page they land on), and an
  // UPDATE against a missing row silently matches nothing — the dismissal
  // would then be lost on the next load even though the UI optimistically
  // hid it. Ensuring the row exists first makes this never lose a dismissal.
  await getOnboardingState(userId, organizationId);
  const [row] = await db
    .update(userOnboarding)
    .set({
      dismissedTips: sql`array(select distinct unnest(${userOnboarding.dismissedTips} || ${tip}::text))`,
      updatedAt: new Date(),
    })
    .where(eq(userOnboarding.userId, userId))
    .returning();
  return row.dismissedTips;
}
