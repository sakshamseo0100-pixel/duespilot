import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, AuthError } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { changePlan, getOrgSubscription } from "@/lib/subscription";
import { planDisplayName, type PlanKey } from "@/lib/plans";
import { notifyOrgManagers } from "@/lib/notifications";

const VALID_PLANS: PlanKey[] = ["FREE", "STARTER", "GROWTH", "CUSTOM"];

// Platform-admin-only: manually move an organization onto a plan. This is
// the real activation mechanism for paid plans today — there is no payment
// gateway wired up yet, so an org only ever reaches STARTER/GROWTH/CUSTOM
// here, after a DuesPilot team member has confirmed payment out of band
// (bank transfer, UPI, etc. arranged via the Contact Sales flow). Nothing
// in the public app flips a plan on its own.
export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    if (!user.isPlatformAdmin) {
      throw new AuthError("Platform admin access required.", 403);
    }

    const body = await req.json();
    const organizationId = String(body.organizationId ?? "");
    const toPlanKey = String(body.planKey ?? "") as PlanKey;
    if (!organizationId || !VALID_PLANS.includes(toPlanKey)) {
      throw new ValidationError("A valid organization id and plan are required.");
    }

    const customCustomerLimit =
      toPlanKey === "CUSTOM" && body.customCustomerLimit != null
        ? Number(body.customCustomerLimit)
        : undefined;
    const customInvoiceLimit =
      toPlanKey === "CUSTOM" && body.customInvoiceLimit != null
        ? Number(body.customInvoiceLimit)
        : undefined;
    const customAiMonthlyAllowance =
      toPlanKey === "CUSTOM" && body.customAiMonthlyAllowance != null
        ? Number(body.customAiMonthlyAllowance)
        : undefined;

    if (
      toPlanKey === "CUSTOM" &&
      (customCustomerLimit === undefined || customInvoiceLimit === undefined)
    ) {
      throw new ValidationError("Custom plans need a customer limit and an invoice limit.");
    }

    const before = await getOrgSubscription(organizationId);
    const eventType = PLAN_RANK[toPlanKey] > PLAN_RANK[before.planKey] ? "UPGRADE" : "DOWNGRADE";

    await changePlan({
      organizationId,
      toPlanKey,
      actorUserId: user.id,
      eventType: toPlanKey === "CUSTOM" ? "CUSTOM_CONFIGURED" : eventType,
      detail: `Set by platform admin ${user.name} <${user.email}>.`,
      customCustomerLimit,
      customInvoiceLimit,
      customAiMonthlyAllowance,
    });

    const after = await getOrgSubscription(organizationId);

    await notifyOrgManagers({
      organizationId,
      type: "SUBSCRIPTION",
      title: `Your plan is now ${planDisplayName(toPlanKey)}`,
      body: `Your DuesPilot plan was updated by our team from ${planDisplayName(before.planKey)} to ${planDisplayName(toPlanKey)}.`,
      link: "/dashboard/billing",
      entityType: "Subscription",
    });

    return NextResponse.json(after);
  } catch (err) {
    return errorResponse(err);
  }
}

const PLAN_RANK: Record<PlanKey, number> = { FREE: 0, STARTER: 1, GROWTH: 2, CUSTOM: 3 };
