import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { organisationEntitlements, organizations, users } from "@/db/schema";
import { getRealAdminUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";
import { requireAnyAdmin } from "@/lib/admin";

// Every grant, active or lapsed, across every organization — so an admin
// doesn't have to open each business individually to see what's currently
// overridden.
export async function GET() {
  try {
    const user = await getRealAdminUser();
    requireAnyAdmin(user);

    const rows = await db
      .select({
        id: organisationEntitlements.id,
        organizationId: organisationEntitlements.organizationId,
        organizationName: organizations.name,
        grantedPlanEquivalent: organisationEntitlements.grantedPlanEquivalent,
        featureKeys: organisationEntitlements.featureKeys,
        additionalCustomerLimit: organisationEntitlements.additionalCustomerLimit,
        additionalInvoiceLimit: organisationEntitlements.additionalInvoiceLimit,
        additionalAiMonthlyAllowance: organisationEntitlements.additionalAiMonthlyAllowance,
        reason: organisationEntitlements.reason,
        grantedByName: users.name,
        startsAt: organisationEntitlements.startsAt,
        expiresAt: organisationEntitlements.expiresAt,
        revokedAt: organisationEntitlements.revokedAt,
      })
      .from(organisationEntitlements)
      .innerJoin(organizations, eq(organisationEntitlements.organizationId, organizations.id))
      .innerJoin(users, eq(organisationEntitlements.grantedByUserId, users.id))
      .orderBy(desc(organisationEntitlements.createdAt));

    return NextResponse.json({
      entitlements: rows.map((r) => ({
        ...r,
        active: !r.revokedAt && r.expiresAt.getTime() > Date.now(),
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
