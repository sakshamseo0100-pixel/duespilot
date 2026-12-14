// Server-side subscription/plan enforcement. Every route that creates a
// customer, creates an invoice, or calls the AI assistant goes through this
// module before doing the real work — it is the one place limits are
// computed and checked, so a direct API call can never bypass what the UI
// shows.
import { and, count, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  organizationSubscriptions,
  customers,
  invoices,
  aiUsageLog,
  subscriptionEvents,
} from "@/db/schema";
import { PLAN_CATALOG, FEATURE_CATALOG, type PlanKey, type AiAccessLevel, type FeatureKey } from "@/lib/plans";
import { getActiveEntitlement } from "@/lib/admin";

// What counts as an "active" invoice against the plan limit: not
// cancelled, and not fully paid. Importantly, PAID is a status *computed*
// from payment allocations (see src/lib/invoices.ts computeEffectiveStatus)
// — it is never written back to the invoices.status column except for the
// two states a human sets explicitly (CANCELLED, DISPUTED). So this can't
// just filter on the stored status column; it has to recompute "is this
// invoice paid off" from its allocations, the same way the rest of the app
// does, or a fully-paid invoice would wrongly count against the limit
// forever. DISPUTED always counts as active regardless of payment amount,
// matching computeEffectiveStatus's own short-circuit.
const ACTIVE_INVOICE_WHERE = sql`
  ${invoices.status} != 'CANCELLED'
  AND ${invoices.status} != 'PAID'
  AND (
    ${invoices.status} = 'DISPUTED'
    OR COALESCE((
      SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = ${invoices.id}
    ), 0) < ${invoices.amount} - 0.01
  )
`;

// A generously high ceiling used only as a fallback for a CUSTOM-plan
// organization whose custom limit hasn't been set yet (shouldn't normally
// happen — set when a platform admin configures the plan — but this keeps
// such an org usable rather than accidentally locked at 0).
const CUSTOM_FALLBACK_LIMIT = 100_000;

export type EffectiveLimits = {
  customerLimit: number;
  invoiceLimit: number;
  aiAccess: AiAccessLevel;
  aiMonthlyAllowance: number;
};

export type UsageSnapshot = {
  customers: number;
  activeInvoices: number;
  aiThisMonth: number;
};

export type ActiveOverride = {
  grantedPlanEquivalent: PlanKey | null;
  featureKeys: FeatureKey[];
  additionalCustomerLimit: number | null;
  additionalInvoiceLimit: number | null;
  additionalAiMonthlyAllowance: number | null;
  reason: string;
  expiresAt: Date;
};

export type OrgSubscription = {
  organizationId: string;
  // The plan the organization actually purchased — never changed by a
  // Super Admin grant. See purchasedPlan vs. limits below: limits may be
  // higher than what purchasedPlan alone would give, because of
  // activeOverride, but purchasedPlan itself is always the ground truth for
  // billing.
  planKey: PlanKey;
  status: "ACTIVE" | "PAST_DUE" | "CANCELLED";
  // Final, merged limits/AI access actually in effect right now — purchased
  // plan plus any active Super Admin override layered on top. Never lower
  // than the purchased plan alone would give.
  limits: EffectiveLimits;
  usage: UsageSnapshot;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  // Present only while a non-expired, non-revoked Super Admin grant exists
  // for this org. Null the instant it expires or is revoked — nothing here
  // ever edits the purchased plan above.
  activeOverride: ActiveOverride | null;
};

export class LimitExceededError extends Error {
  code = "LIMIT_EXCEEDED" as const;
  constructor(
    public resource: "customers" | "invoices",
    public limit: number,
    public current: number,
    public currentPlan: PlanKey
  ) {
    super(
      `You've reached your ${currentPlan === "FREE" ? "Free" : currentPlan} plan limit of ${limit} ${resource}.`
    );
  }
}

export class AiAccessError extends Error {
  code: "AI_NOT_ON_PLAN" | "AI_ALLOWANCE_EXCEEDED";
  constructor(code: "AI_NOT_ON_PLAN" | "AI_ALLOWANCE_EXCEEDED", message: string) {
    super(message);
    this.code = code;
  }
}

export class FeatureNotAvailableError extends Error {
  code = "FEATURE_NOT_AVAILABLE" as const;
  constructor(
    public feature: FeatureKey,
    public requiredPlan: PlanKey,
    label: string
  ) {
    super(`${label} is not available on your current plan.`);
  }
}

function effectiveLimitsFor(
  planKey: PlanKey,
  custom: {
    customCustomerLimit: number | null;
    customInvoiceLimit: number | null;
    customAiMonthlyAllowance: number | null;
  }
): EffectiveLimits {
  if (planKey === "CUSTOM") {
    return {
      customerLimit: custom.customCustomerLimit ?? CUSTOM_FALLBACK_LIMIT,
      invoiceLimit: custom.customInvoiceLimit ?? CUSTOM_FALLBACK_LIMIT,
      aiAccess: "CUSTOM",
      aiMonthlyAllowance: custom.customAiMonthlyAllowance ?? CUSTOM_FALLBACK_LIMIT,
    };
  }
  const plan = PLAN_CATALOG[planKey];
  return {
    customerLimit: plan.customerLimit,
    invoiceLimit: plan.invoiceLimit,
    aiAccess: plan.aiAccess,
    aiMonthlyAllowance: plan.aiMonthlyAllowance,
  };
}

async function ensureSubscriptionRow(organizationId: string) {
  const [existing] = await db
    .select()
    .from(organizationSubscriptions)
    .where(eq(organizationSubscriptions.organizationId, organizationId))
    .limit(1);
  if (existing) return existing;

  // Defensive fallback only — every org should get a row at signup time (or
  // via the one-off backfill migration for pre-existing orgs). If one is
  // somehow missing, create it on FREE rather than erroring the whole app.
  const [created] = await db
    .insert(organizationSubscriptions)
    .values({ organizationId, planKey: "FREE", status: "ACTIVE" })
    .returning();
  return created;
}

export async function getOrgSubscription(organizationId: string): Promise<OrgSubscription> {
  const sub = await ensureSubscriptionRow(organizationId);

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [[customerCountRow], [invoiceCountRow], [aiCountRow]] = await Promise.all([
    db
      .select({ n: count() })
      .from(customers)
      .where(eq(customers.organizationId, organizationId)),
    db
      .select({ n: count() })
      .from(invoices)
      .where(and(eq(invoices.organizationId, organizationId), ACTIVE_INVOICE_WHERE)),
    db
      .select({ n: count() })
      .from(aiUsageLog)
      .where(
        and(eq(aiUsageLog.organizationId, organizationId), gte(aiUsageLog.createdAt, monthStart))
      ),
  ]);

  const planLimits = effectiveLimitsFor(sub.planKey, sub);

  // Layer any active Super Admin grant on top. Always additive — an
  // override can only raise a limit or add AI access, never lower what the
  // purchased plan already gives, and it never changes sub.planKey itself.
  const override = await getActiveEntitlement(organizationId);
  let limits = planLimits;
  let activeOverride: ActiveOverride | null = null;
  if (override) {
    const overrideFeatureKeys = (override.featureKeys ?? []) as FeatureKey[];
    const grantedPlan = override.grantedPlanEquivalent as PlanKey | null;
    const grantedPlanLimits = grantedPlan ? effectiveLimitsFor(grantedPlan, sub) : null;

    const customerLimit = Math.max(
      planLimits.customerLimit,
      grantedPlanLimits?.customerLimit ?? 0,
      planLimits.customerLimit + (override.additionalCustomerLimit ?? 0)
    );
    const invoiceLimit = Math.max(
      planLimits.invoiceLimit,
      grantedPlanLimits?.invoiceLimit ?? 0,
      planLimits.invoiceLimit + (override.additionalInvoiceLimit ?? 0)
    );
    const aiMonthlyAllowance = Math.max(
      planLimits.aiMonthlyAllowance,
      grantedPlanLimits?.aiMonthlyAllowance ?? 0,
      planLimits.aiMonthlyAllowance + (override.additionalAiMonthlyAllowance ?? 0)
    );
    // AI access level only ever goes up, never down: NONE < LIMITED < FULL.
    const AI_RANK: Record<AiAccessLevel, number> = { NONE: 0, LIMITED: 1, FULL: 2, CUSTOM: 3 };
    const grantImpliesAi =
      overrideFeatureKeys.length > 0 || aiMonthlyAllowance > planLimits.aiMonthlyAllowance;
    const candidateAiAccess: AiAccessLevel = grantedPlanLimits?.aiAccess ?? (grantImpliesAi ? "LIMITED" : "NONE");
    const aiAccess =
      AI_RANK[candidateAiAccess] > AI_RANK[planLimits.aiAccess] ? candidateAiAccess : planLimits.aiAccess;

    limits = { customerLimit, invoiceLimit, aiAccess, aiMonthlyAllowance };
    activeOverride = {
      grantedPlanEquivalent: grantedPlan,
      featureKeys: overrideFeatureKeys,
      additionalCustomerLimit: override.additionalCustomerLimit,
      additionalInvoiceLimit: override.additionalInvoiceLimit,
      additionalAiMonthlyAllowance: override.additionalAiMonthlyAllowance,
      reason: override.reason,
      expiresAt: override.expiresAt,
    };
  }

  return {
    organizationId,
    planKey: sub.planKey,
    status: sub.status,
    limits,
    usage: {
      customers: customerCountRow?.n ?? 0,
      activeInvoices: invoiceCountRow?.n ?? 0,
      aiThisMonth: aiCountRow?.n ?? 0,
    },
    currentPeriodStart: sub.currentPeriodStart,
    currentPeriodEnd: sub.currentPeriodEnd,
    activeOverride,
  };
}

// Used by any page/route that gates one specific feature. Checks the
// purchased plan's own feature access first (nothing here downgrades what a
// plan already includes), then any active Super Admin grant.
//
// Each entry is the lowest plan that includes the feature outright, per the
// plan catalog's own feature list (src/lib/plans.ts) — keep the two in sync.
// A feature with no entry here is available on every plan (no gate).
const PLAN_RANK: Record<PlanKey, number> = { FREE: 0, STARTER: 1, GROWTH: 2, CUSTOM: 3 };

const FEATURE_MIN_PLAN: Partial<Record<FeatureKey, PlanKey>> = {
  CUSTOM_FIELDS: "GROWTH",
  ADVANCED_ANALYTICS: "GROWTH",
  CUSTOMER_INTELLIGENCE: "GROWTH",
  // WhatsApp reminders and bank reconciliation are on every plan, Free
  // included — no entry here, so hasFeature() lets them through outright.
  DISPUTES_MANAGEMENT: "GROWTH",
  COLLECTIONS_WORKLIST: "GROWTH",
  DEVELOPER_API: "GROWTH",
  CRM_INTEGRATIONS: "GROWTH",
  LEGAL_NOTICE: "GROWTH",
  ERP_EXPORT: "GROWTH",
};

export async function hasFeature(organizationId: string, feature: FeatureKey): Promise<boolean> {
  const minPlan = FEATURE_MIN_PLAN[feature];
  if (!minPlan) return true; // not gated by plan tier at all

  const sub = await getOrgSubscription(organizationId);
  if (PLAN_RANK[sub.planKey] >= PLAN_RANK[minPlan]) return true;

  const override = await getActiveEntitlement(organizationId);
  if (!override) return false;
  const grantedPlan = override.grantedPlanEquivalent as PlanKey | null;
  if (grantedPlan && PLAN_RANK[grantedPlan] >= PLAN_RANK[minPlan]) return true;
  return ((override.featureKeys ?? []) as FeatureKey[]).includes(feature);
}

// Call before letting a request through to a plan-gated feature. Throws
// FeatureNotAvailableError (mirrors assertWithinLimit/requireAiAccess) so
// api-helpers.ts can turn it into a structured 403 the UI recognizes.
export async function requireFeature(organizationId: string, feature: FeatureKey): Promise<void> {
  if (await hasFeature(organizationId, feature)) return;
  const minPlan = FEATURE_MIN_PLAN[feature] ?? "GROWTH";
  const label = FEATURE_CATALOG[feature]?.label ?? feature;
  throw new FeatureNotAvailableError(feature, minPlan, label);
}

// Call before inserting `additional` more rows of the given resource.
// Throws LimitExceededError if that would put usage over the plan's limit.
export async function assertWithinLimit(
  organizationId: string,
  resource: "customers" | "invoices",
  additional = 1
): Promise<void> {
  const sub = await getOrgSubscription(organizationId);
  const limit = resource === "customers" ? sub.limits.customerLimit : sub.limits.invoiceLimit;
  const current = resource === "customers" ? sub.usage.customers : sub.usage.activeInvoices;
  if (current + additional > limit) {
    throw new LimitExceededError(resource, limit, current, sub.planKey);
  }
}

// Call before actually invoking the AI model. Throws AiAccessError if the
// plan has no AI access at all, or if the monthly allowance is used up.
// Does NOT record usage itself — call recordAiUsage() only after a real,
// successful answer, so a blocked request never counts against anything.
export async function requireAiAccess(organizationId: string): Promise<OrgSubscription> {
  const sub = await getOrgSubscription(organizationId);
  if (sub.limits.aiAccess === "NONE") {
    throw new AiAccessError(
      "AI_NOT_ON_PLAN",
      "AI insights are not available on your current plan. Upgrade to Starter or Growth to unlock AI-powered receivables intelligence."
    );
  }
  if (sub.usage.aiThisMonth >= sub.limits.aiMonthlyAllowance) {
    throw new AiAccessError(
      "AI_ALLOWANCE_EXCEEDED",
      `You've used all ${sub.limits.aiMonthlyAllowance} AI questions included in your ${sub.planKey === "CUSTOM" ? "plan" : PLAN_CATALOG[sub.planKey as Exclude<PlanKey, "CUSTOM">].name + " plan"} this month. It resets at the start of next month, or upgrade for a higher allowance.`
    );
  }
  return sub;
}

export async function recordAiUsage(organizationId: string, userId: string): Promise<void> {
  await db.insert(aiUsageLog).values({ organizationId, userId });
}

export async function changePlan(params: {
  organizationId: string;
  toPlanKey: PlanKey;
  actorUserId?: string;
  eventType: "SIGNUP_FREE" | "UPGRADE" | "DOWNGRADE" | "CUSTOM_CONFIGURED";
  detail?: string;
  customCustomerLimit?: number | null;
  customInvoiceLimit?: number | null;
  customAiMonthlyAllowance?: number | null;
}): Promise<void> {
  const [existing] = await db
    .select()
    .from(organizationSubscriptions)
    .where(eq(organizationSubscriptions.organizationId, params.organizationId))
    .limit(1);

  if (existing) {
    await db
      .update(organizationSubscriptions)
      .set({
        planKey: params.toPlanKey,
        customCustomerLimit:
          params.toPlanKey === "CUSTOM" ? params.customCustomerLimit ?? existing.customCustomerLimit : null,
        customInvoiceLimit:
          params.toPlanKey === "CUSTOM" ? params.customInvoiceLimit ?? existing.customInvoiceLimit : null,
        customAiMonthlyAllowance:
          params.toPlanKey === "CUSTOM"
            ? params.customAiMonthlyAllowance ?? existing.customAiMonthlyAllowance
            : null,
        updatedAt: new Date(),
      })
      .where(eq(organizationSubscriptions.organizationId, params.organizationId));
  } else {
    await db.insert(organizationSubscriptions).values({
      organizationId: params.organizationId,
      planKey: params.toPlanKey,
      status: "ACTIVE",
      customCustomerLimit: params.toPlanKey === "CUSTOM" ? params.customCustomerLimit : null,
      customInvoiceLimit: params.toPlanKey === "CUSTOM" ? params.customInvoiceLimit : null,
      customAiMonthlyAllowance: params.toPlanKey === "CUSTOM" ? params.customAiMonthlyAllowance : null,
    });
  }

  await db.insert(subscriptionEvents).values({
    organizationId: params.organizationId,
    eventType: params.eventType,
    fromPlanKey: existing?.planKey ?? null,
    toPlanKey: params.toPlanKey,
    actorUserId: params.actorUserId,
    detail: params.detail,
  });
}
