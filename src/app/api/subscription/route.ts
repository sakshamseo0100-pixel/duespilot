import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { billingInvoices, subscriptionEvents } from "@/db/schema";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { getOrgSubscription, hasFeature } from "@/lib/subscription";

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

// Customer-facing self-serve plan changes are downgrade-only by design —
// there is no payment gateway wired up yet, so moving to a HIGHER plan
// always goes through Contact Sales + a platform admin confirming payment
// out of band (see /api/platform/organizations/subscription, which is the
// only route that can move an org onto a higher plan).
//
// Downgrade used to be available here as a direct, in-app action. Product
// decision: customers should never be offered a downgrade path from inside
// their own billing page — if they want to move to a lower plan they talk
// to us first. So this route no longer performs ANY plan change on behalf
// of a customer, upgrade or downgrade. It is kept (rather than deleted) so
// a POST here fails loudly and on purpose instead of 405ing with no
// explanation, in case anything ever tries to call it again.
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    // Touch the body so a malformed request still gets a clean 400 instead
    // of masking the real reason behind a parse error.
    await req.json().catch(() => ({}));

    throw new ValidationError(
      "Plan changes aren't self-serve. To move to a higher plan, use Upgrade / Contact Sales below — our team will activate it. To move to a lower plan, contact support."
    );
  } catch (err) {
    return errorResponse(err);
  }
}
