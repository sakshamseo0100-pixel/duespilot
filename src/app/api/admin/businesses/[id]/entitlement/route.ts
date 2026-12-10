import { NextRequest, NextResponse } from "next/server";
import { getRealAdminUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { requireSuperAdmin, grantEntitlement, revokeEntitlement } from "@/lib/admin";
import { FEATURE_KEYS, type FeatureKey } from "@/lib/plans";

const PLAN_KEYS = ["FREE", "STARTER", "GROWTH", "CUSTOM"] as const;

// Grant Access: one form, one row, one audit entry — duration, reason,
// features and limit overrides are always set together (see
// organisation_entitlements' comment in schema.ts).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getRealAdminUser();
    requireSuperAdmin(user);
    const { id } = await params;
    const body = await req.json();

    const reason = String(body.reason ?? "").trim();
    if (!reason) throw new ValidationError("A reason is required to grant access.", { reason: "Required." });

    const featureKeys: FeatureKey[] = Array.isArray(body.featureKeys)
      ? body.featureKeys.filter((k: string) => FEATURE_KEYS.includes(k as FeatureKey))
      : [];

    const grantedPlanEquivalent =
      body.grantedPlanEquivalent && PLAN_KEYS.includes(body.grantedPlanEquivalent)
        ? (body.grantedPlanEquivalent as (typeof PLAN_KEYS)[number])
        : null;

    let expiresAt: Date;
    if (body.expiresAt) {
      expiresAt = new Date(body.expiresAt);
    } else {
      const days = Number(body.durationDays ?? 30);
      expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }
    if (isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
      throw new ValidationError("Expiry must be a valid date in the future.", { expiresAt: "Invalid." });
    }

    if (
      !grantedPlanEquivalent &&
      featureKeys.length === 0 &&
      body.additionalCustomerLimit == null &&
      body.additionalInvoiceLimit == null &&
      body.additionalAiMonthlyAllowance == null
    ) {
      throw new ValidationError("Grant at least one plan equivalent, feature, or limit override.");
    }

    await grantEntitlement({
      organizationId: id,
      grantedPlanEquivalent,
      featureKeys,
      additionalCustomerLimit: body.additionalCustomerLimit != null ? Number(body.additionalCustomerLimit) : null,
      additionalInvoiceLimit: body.additionalInvoiceLimit != null ? Number(body.additionalInvoiceLimit) : null,
      additionalAiMonthlyAllowance:
        body.additionalAiMonthlyAllowance != null ? Number(body.additionalAiMonthlyAllowance) : null,
      reason,
      expiresAt,
      grantedByUserId: user.id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getRealAdminUser();
    requireSuperAdmin(user);
    const { id } = await params;
    await revokeEntitlement({ organizationId: id, adminUserId: user.id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
