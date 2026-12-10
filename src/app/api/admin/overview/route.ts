import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getRealAdminUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";
import { requireAnyAdmin } from "@/lib/admin";

export async function GET() {
  try {
    const user = await getRealAdminUser();
    requireAnyAdmin(user);

    const [orgStats] = await db.execute<{
      total: number;
      active: number;
      suspended: number;
      signups_30d: number;
    }>(sql`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'ACTIVE')::int AS active,
        COUNT(*) FILTER (WHERE status = 'SUSPENDED')::int AS suspended,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int AS signups_30d
      FROM organizations
    `);

    const planMixRows = await db.execute<{ plan_key: string; count: number }>(sql`
      SELECT plan_key, COUNT(*)::int AS count FROM organization_subscriptions GROUP BY plan_key
    `);

    const [entitlementStats] = await db.execute<{ active: number }>(sql`
      SELECT COUNT(*)::int AS active
      FROM organisation_entitlements
      WHERE revoked_at IS NULL AND expires_at > NOW()
    `);

    const [supportStats] = await db.execute<{ active: number }>(sql`
      SELECT COUNT(*)::int AS active
      FROM support_access_sessions
      WHERE ended_at IS NULL AND expires_at > NOW()
    `);

    return NextResponse.json({
      organizations: orgStats ?? { total: 0, active: 0, suspended: 0, signups_30d: 0 },
      planMix: planMixRows.map((r) => ({ planKey: r.plan_key, count: Number(r.count) })),
      activeEntitlements: entitlementStats?.active ?? 0,
      activeSupportSessions: supportStats?.active ?? 0,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
