"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { api } from "@/lib/api-client";
import { FEATURE_CATALOG, planDisplayName, type FeatureKey, type PlanKey } from "@/lib/plans";

type Entitlement = {
  id: string; organizationId: string; organizationName: string;
  grantedPlanEquivalent: PlanKey | null; featureKeys: FeatureKey[];
  additionalCustomerLimit: number | null; additionalInvoiceLimit: number | null;
  additionalAiMonthlyAllowance: number | null; reason: string; grantedByName: string;
  startsAt: string; expiresAt: string; revokedAt: string | null; active: boolean;
};

export default function TemporaryAccessPage() {
  const [entitlements, setEntitlements] = useState<Entitlement[] | null>(null);

  useEffect(() => {
    api.get<{ entitlements: Entitlement[] }>("/api/admin/temporary-access").then((d) => setEntitlements(d.entitlements));
  }, []);

  if (!entitlements) return <Loader2 className="mx-auto mt-20 h-6 w-6 animate-spin text-ink-soft" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy">Temporary Access</h1>
        <p className="mt-1 text-sm text-ink-soft">Every Super Admin grant, active or lapsed, across every business.</p>
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Grant</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Granted by</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {entitlements.map((e) => (
                <tr key={e.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`/admin/businesses/${e.organizationId}`} className="font-medium text-blue hover:underline">
                      {e.organizationName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">
                    {e.grantedPlanEquivalent && <div>{planDisplayName(e.grantedPlanEquivalent)}-level</div>}
                    {e.featureKeys.length > 0 && <div>{e.featureKeys.map((k) => FEATURE_CATALOG[k].label).join(", ")}</div>}
                    {(e.additionalCustomerLimit || e.additionalInvoiceLimit || e.additionalAiMonthlyAllowance) && (
                      <div>
                        {e.additionalCustomerLimit ? `+${e.additionalCustomerLimit} customers ` : ""}
                        {e.additionalInvoiceLimit ? `+${e.additionalInvoiceLimit} invoices ` : ""}
                        {e.additionalAiMonthlyAllowance ? `+${e.additionalAiMonthlyAllowance} AI/mo` : ""}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{e.reason}</td>
                  <td className="px-4 py-3 text-ink-soft">{e.grantedByName}</td>
                  <td className="px-4 py-3 text-ink-soft">{new Date(e.expiresAt).toLocaleString("en-IN")}</td>
                  <td className="px-4 py-3">
                    <Badge tone={e.active ? "teal" : "neutral"}>
                      {e.active ? "Active" : e.revokedAt ? "Revoked" : "Expired"}
                    </Badge>
                  </td>
                </tr>
              ))}
              {entitlements.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-ink-soft">No grants yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
