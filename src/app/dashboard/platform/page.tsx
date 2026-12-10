import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/db";
import { organizations, users, customers, invoices, organizationSubscriptions } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { Card, CardHeader } from "@/components/ui/Card";
import { LeadsTable } from "@/components/platform/LeadsTable";
import { OrgPlanEditor } from "@/components/platform/OrgPlanEditor";
import type { PlanKey } from "@/lib/plans";

export const metadata: Metadata = {
  title: "Platform",
};

export const dynamic = "force-dynamic";

export default async function PlatformPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard/platform");
  if (!user.isPlatformAdmin) redirect("/dashboard");

  const rows = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      source: organizations.source,
      createdAt: organizations.createdAt,
      userCount: sql<number>`count(distinct ${users.id})`.mapWith(Number),
      customerCount: sql<number>`count(distinct ${customers.id})`.mapWith(Number),
      invoiceCount: sql<number>`count(distinct ${invoices.id})`.mapWith(Number),
    })
    .from(organizations)
    .leftJoin(users, eq(users.organizationId, organizations.id))
    .leftJoin(customers, eq(customers.organizationId, organizations.id))
    .leftJoin(invoices, eq(invoices.organizationId, organizations.id))
    .groupBy(organizations.id)
    .orderBy(organizations.createdAt);

  const owners = await db
    .select({ organizationId: users.organizationId, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.role, "OWNER"));
  const ownerByOrg = new Map(owners.map((o) => [o.organizationId, o]));

  const subs = await db.select().from(organizationSubscriptions);
  const subByOrg = new Map(subs.map((s) => [s.organizationId, s]));

  const signupCount = rows.filter((r) => r.source === "SIGNUP").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy">Platform</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Every organization using DuesPilot — {rows.length} total, {signupCount} from self-service signup.
          </p>
        </div>
        <Link
          href="/dashboard/platform/features"
          className="rounded-lg border border-border bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-bg"
        >
          Product Improvement &amp; A&ndash;Z Gap Analysis →
        </Link>
      </div>

      <Card>
        <CardHeader>
          <h2 className="font-semibold text-ink">Organizations</h2>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Signed up</th>
                <th className="px-4 py-3 text-right">Users</th>
                <th className="px-4 py-3 text-right">Customers</th>
                <th className="px-4 py-3 text-right">Invoices</th>
                <th className="px-4 py-3 text-right">Plan</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((org) => {
                const owner = ownerByOrg.get(org.id);
                const sub = subByOrg.get(org.id);
                return (
                  <tr key={org.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-medium text-ink">{org.name}</td>
                    <td className="px-4 py-3 text-ink-soft">
                      {owner ? (
                        <>
                          {owner.name}
                          <div className="text-xs">{owner.email}</div>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          org.source === "SIGNUP"
                            ? "rounded-full bg-teal/10 px-2 py-0.5 text-xs font-semibold text-teal"
                            : "rounded-full bg-bg px-2 py-0.5 text-xs font-semibold text-ink-soft"
                        }
                      >
                        {org.source === "SIGNUP" ? "Self-service" : "Seeded"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ink-soft">
                      {new Date(org.createdAt).toLocaleDateString("en-IN", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-3 text-right text-ink">{org.userCount}</td>
                    <td className="px-4 py-3 text-right text-ink">{org.customerCount}</td>
                    <td className="px-4 py-3 text-right text-ink">{org.invoiceCount}</td>
                    <td className="px-4 py-3 text-right">
                      <OrgPlanEditor
                        organizationId={org.id}
                        initialPlan={(sub?.planKey ?? "FREE") as PlanKey}
                        initialCustomerLimit={sub?.customCustomerLimit ?? null}
                        initialInvoiceLimit={sub?.customInvoiceLimit ?? null}
                        initialAiAllowance={sub?.customAiMonthlyAllowance ?? null}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <LeadsTable />
    </div>
  );
}
