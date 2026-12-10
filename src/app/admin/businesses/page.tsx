import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/db";
import { organizations, users, customers, invoices, organizationSubscriptions } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { Card } from "@/components/ui/Card";
import { planDisplayName, type PlanKey } from "@/lib/plans";
import { BusinessSearchBox } from "@/components/admin/BusinessSearchBox";

export const metadata: Metadata = { title: "Businesses" };
export const dynamic = "force-dynamic";

export default async function BusinessesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;

  const rows = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      phone: organizations.phone,
      status: organizations.status,
      createdAt: organizations.createdAt,
      customerCount: sql<number>`count(distinct ${customers.id})`.mapWith(Number),
      invoiceCount: sql<number>`count(distinct ${invoices.id})`.mapWith(Number),
    })
    .from(organizations)
    .leftJoin(customers, eq(customers.organizationId, organizations.id))
    .leftJoin(invoices, eq(invoices.organizationId, organizations.id))
    .groupBy(organizations.id)
    .orderBy(organizations.createdAt);

  const owners = await db
    .select({
      organizationId: users.organizationId,
      name: users.name,
      email: users.email,
      lastLoginAt: users.lastLoginAt,
    })
    .from(users)
    .where(eq(users.role, "OWNER"));
  const ownerByOrg = new Map(owners.map((o) => [o.organizationId, o]));

  const subs = await db.select().from(organizationSubscriptions);
  const subByOrg = new Map(subs.map((s) => [s.organizationId, s]));

  const needle = (q ?? "").trim().toLowerCase();
  const filtered = !needle
    ? rows
    : rows.filter((r) => {
        const owner = ownerByOrg.get(r.id);
        return (
          r.name.toLowerCase().includes(needle) ||
          r.id.toLowerCase().includes(needle) ||
          (owner?.email ?? "").toLowerCase().includes(needle) ||
          (owner?.name ?? "").toLowerCase().includes(needle)
        );
      });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy">Businesses</h1>
          <p className="mt-1 text-sm text-ink-soft">{filtered.length} of {rows.length} organizations.</p>
        </div>
        <BusinessSearchBox defaultValue={q ?? ""} />
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Registered</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Customers</th>
                <th className="px-4 py-3 text-right">Invoices</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Last login</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((org) => {
                const owner = ownerByOrg.get(org.id);
                const sub = subByOrg.get(org.id);
                return (
                  <tr key={org.id} className="border-b border-border last:border-0 hover:bg-bg">
                    <td className="px-4 py-3">
                      <Link href={`/admin/businesses/${org.id}`} className="font-medium text-blue hover:underline">
                        {org.name}
                      </Link>
                      <div className="text-xs text-ink-soft">{org.id}</div>
                    </td>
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
                    <td className="px-4 py-3 text-ink-soft">{org.phone ?? "—"}</td>
                    <td className="px-4 py-3 text-ink-soft">
                      {new Date(org.createdAt).toLocaleDateString("en-IN", { year: "numeric", month: "short", day: "numeric" })}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          org.status === "SUSPENDED"
                            ? "rounded-full bg-error/10 px-2 py-0.5 text-xs font-semibold text-error"
                            : "rounded-full bg-success/10 px-2 py-0.5 text-xs font-semibold text-success"
                        }
                      >
                        {org.status === "SUSPENDED" ? "Suspended" : "Active"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-ink">{org.customerCount}</td>
                    <td className="px-4 py-3 text-right text-ink">{org.invoiceCount}</td>
                    <td className="px-4 py-3 text-ink-soft">{planDisplayName((sub?.planKey ?? "FREE") as PlanKey)}</td>
                    <td className="px-4 py-3 text-ink-soft">
                      {owner?.lastLoginAt ? new Date(owner.lastLoginAt).toLocaleDateString("en-IN") : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
