import type { Metadata } from "next";
import Link from "next/link";
import { Building2, ShieldAlert, Clock, LifeBuoy } from "lucide-react";
import { db } from "@/db";
import { organizations } from "@/db/schema";
import { sql } from "drizzle-orm";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { planDisplayName, type PlanKey } from "@/lib/plans";

export const metadata: Metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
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
    SELECT COUNT(*)::int AS active FROM organisation_entitlements WHERE revoked_at IS NULL AND expires_at > NOW()
  `);

  const [supportStats] = await db.execute<{ active: number }>(sql`
    SELECT COUNT(*)::int AS active FROM support_access_sessions WHERE ended_at IS NULL AND expires_at > NOW()
  `);

  const stats = orgStats ?? { total: 0, active: 0, suspended: 0, signups_30d: 0 };

  const kpis = [
    { label: "Total businesses", value: stats.total, icon: Building2 },
    { label: "Suspended", value: stats.suspended, icon: ShieldAlert },
    { label: "Active temporary grants", value: entitlementStats?.active ?? 0, icon: Clock },
    { label: "Active support sessions", value: supportStats?.active ?? 0, icon: LifeBuoy },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy">Overview</h1>
        <p className="mt-1 text-sm text-ink-soft">
          {stats.total} organizations · {stats.signups_30d} signed up in the last 30 days.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardBody className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy/5 text-navy">
                <k.icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">{k.label}</p>
                <p className="text-xl font-bold text-ink">{k.value}</p>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Plan mix</h2></CardHeader>
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {planMixRows.map((r) => (
            <div key={r.plan_key} className="rounded-lg border border-border p-3 text-center">
              <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">
                {planDisplayName(r.plan_key as PlanKey)}
              </p>
              <p className="mt-1 text-lg font-bold text-ink">{r.count}</p>
            </div>
          ))}
        </CardBody>
      </Card>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link href="/admin/businesses" className="rounded-lg border border-border bg-white px-3.5 py-2 font-semibold text-ink hover:bg-bg">
          View all businesses →
        </Link>
        <Link href="/admin/temporary-access" className="rounded-lg border border-border bg-white px-3.5 py-2 font-semibold text-ink hover:bg-bg">
          Temporary access grants →
        </Link>
        <Link href="/admin/audit-logs" className="rounded-lg border border-border bg-white px-3.5 py-2 font-semibold text-ink hover:bg-bg">
          Audit logs →
        </Link>
      </div>
    </div>
  );
}
