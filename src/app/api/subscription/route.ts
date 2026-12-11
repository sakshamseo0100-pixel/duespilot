import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { billingInvoices, subscriptionEvents } from "@/db/schema";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { getOrgSubscription, changePlan, hasFeature } from "@/lib/subscription";
import type { PlanKey } from "@/lib/plans";
import { planDisplayName } from "@/lib/plans";
import { notifyOrgManagers } from "@/lib/notifications";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const [sub, billingHistory, planHistory, advancedAnalyticsEnabled] = await Promise.all([
      getOrgSubscription(user.organizationId),
      db
        .select()
        .from(billingInvoices)
        .where(eq(billingInvoices.organizationId, user.organizationId))
        .orderBy(desc(billingInvoices.createdAt))
        .limit(20),
      db
        .select()
        .from(subscriptionEvents)
        .where(eq(subscriptionEvents.organizationId, user.organizationId))
        .orderBy(desc(subscriptionEvents.createdAt))
        .limit(10),
      hasFeature(user.organizationId, "ADVANCED_ANALYTICS"),
    ]);

    return NextResponse.json({ ...sub, billingHistory, planHistory, advancedAnalyticsEnabled });
  } catch (err) {
    return errorResponse(err);
  }
}

const SELF_SERVICE_DOWNGRADE_TARGETS: PlanKey[] = ["FREE", "STARTER", "GROWTH"];

// Self-serve downgrade only — no payment gateway is wired up yet, so moving
// to a higher plan happens through Contact Sales + a platform admin (see
// /api/platform/organizations/subscription). Downgrading never requires a
// payment, so it's safe to do here directly. Nothing is ever deleted: a
// downgrade just changes the limit an org is checked against going forward.
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);

    const body = await req.json();
    const toPlanKey = String(body.planKey ?? "") as PlanKey;
    if (!SELF_SERVICE_DOWNGRADE_TARGETS.includes(toPlanKey)) {
      throw new ValidationError("Only Free, Starter or Growth can be selected here.");
    }

    const current = await getOrgSubscription(user.organizationId);
    const rank: Record<PlanKey, number> = { FREE: 0, STARTER: 1, GROWTH: 2, CUSTOM: 3 };
    if (rank[toPlanKey] > rank[current.planKey]) {
      throw new ValidationError(
        "Upgrading isn't self-serve yet — use the Upgrade button to contact our team."
      );
    }
    if (toPlanKey === current.planKey) {
      return NextResponse.json(current);
    }

    await changePlan({
      organizationId: user.organizationId,
      toPlanKey,
      actorUserId: user.id,
      eventType: "DOWNGRADE",
      detail: `${user.name} <${user.email}> downgraded from ${current.planKey} to ${toPlanKey}.`,
    });

    const after = await getOrgSubscription(user.organizationId);

    await notifyOrgManagers({
      organizationId: user.organizationId,
      type: "SUBSCRIPTION",
      title: `Plan changed to ${planDisplayName(toPlanKey)}`,
      body: `${user.name} changed the plan from ${planDisplayName(current.planKey)} to ${planDisplayName(toPlanKey)}.`,
      link: "/dashboard/billing",
      entityType: "Subscription",
    });

    return NextResponse.json(after);
  } catch (err) {
    return errorResponse(err);
  }
}
