"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, CreditCard, Sparkles, Users, FileText, Loader2 } from "lucide-react";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { api } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";
import { PLAN_CATALOG, CUSTOM_PLAN_DISPLAY, nextPlanAbove, type PlanKey } from "@/lib/plans";

const CAN_MANAGE = ["OWNER", "ADMIN"];

type Subscription = {
  organizationId: string;
  planKey: PlanKey;
  status: "ACTIVE" | "PAST_DUE" | "CANCELLED";
  limits: { customerLimit: number; invoiceLimit: number; aiAccess: string; aiMonthlyAllowance: number };
  usage: { customers: number; activeInvoices: number; aiThisMonth: number };
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  billingHistory: {
    id: string;
    planKey: PlanKey;
    amountInr: number;
    provider: string;
    status: string;
    createdAt: string;
  }[];
  planHistory: {
    id: string;
    eventType: string;
    fromPlanKey: PlanKey | null;
    toPlanKey: PlanKey;
    detail: string | null;
    createdAt: string;
  }[];
};

const DOWNGRADE_TARGETS: PlanKey[] = ["FREE", "STARTER", "GROWTH"];
const PLAN_RANK: Record<PlanKey, number> = { FREE: 0, STARTER: 1, GROWTH: 2, CUSTOM: 3 };

function planName(key: PlanKey): string {
  return key === "CUSTOM" ? CUSTOM_PLAN_DISPLAY.name : PLAN_CATALOG[key].name;
}

function planPrice(key: PlanKey): string {
  if (key === "CUSTOM") return "Custom pricing";
  const price = PLAN_CATALOG[key].priceMonthlyInr;
  return price === 0 ? "Free" : `₹${price.toLocaleString("en-IN")}/month`;
}

export default function BillingPage() {
  const session = useSession();
  const [sub, setSub] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [downgradeTarget, setDowngradeTarget] = useState<PlanKey | null>(null);
  const [downgrading, setDowngrading] = useState(false);
  const [downgradeError, setDowngradeError] = useState<string | null>(null);

  function load() {
    api
      .get<Subscription>("/api/subscription")
      .then(setSub)
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  if (loading || !sub) {
    return (
      <div className="flex h-64 items-center justify-center text-ink-soft">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const canManage = CAN_MANAGE.includes(session.role);
  const suggested = nextPlanAbove(sub.planKey);
  const overCustomerLimit = sub.usage.customers > sub.limits.customerLimit;
  const overInvoiceLimit = sub.usage.activeInvoices > sub.limits.invoiceLimit;
  const aiBlocked = sub.limits.aiAccess === "NONE";

  async function confirmDowngrade() {
    if (!downgradeTarget) return;
    setDowngrading(true);
    setDowngradeError(null);
    try {
      await api.post("/api/subscription", { planKey: downgradeTarget });
      setDowngradeTarget(null);
      load();
    } catch (err) {
      setDowngradeError(err instanceof Error ? err.message : "Could not change plan.");
    } finally {
      setDowngrading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy">Plan &amp; Billing</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Your current plan, usage against its limits, and billing history.
        </p>
      </div>

      {(overCustomerLimit || overInvoiceLimit) && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">You&rsquo;re over your plan&rsquo;s limits</p>
            <p className="mt-0.5 text-ink-soft">
              All your existing records are safe and fully visible — nothing has been deleted. You
              just won&rsquo;t be able to add {overCustomerLimit && overInvoiceLimit ? "new customers or invoices" : overCustomerLimit ? "new customers" : "new invoices"} until
              usage is back within your plan&rsquo;s limits, or you upgrade.
            </p>
          </div>
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">Current plan</p>
            <h2 className="mt-1 text-lg font-bold text-navy">{planName(sub.planKey)}</h2>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold text-ink">{planPrice(sub.planKey)}</p>
            <p className="text-xs text-ink-soft">
              Next billing date: {sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).toLocaleDateString("en-IN", { year: "numeric", month: "short", day: "numeric" }) : "—"}
            </p>
          </div>
        </CardHeader>
        <CardBody className="flex flex-wrap gap-3">
          {suggested && (
            <Button href="/contact" variant="primary" size="sm">
              Upgrade to {planName(suggested)} <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button href="/pricing" variant="outline" size="sm">
            View Pricing
          </Button>
          {canManage && sub.planKey !== "CUSTOM" && (
            <div className="flex flex-wrap gap-2">
              {DOWNGRADE_TARGETS.filter((p) => PLAN_RANK[p] < PLAN_RANK[sub.planKey]).map((p) => (
                <Button key={p} variant="ghost" size="sm" onClick={() => setDowngradeTarget(p)}>
                  Downgrade to {planName(p)}
                </Button>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <UsageCard
          icon={Users}
          label="Customers"
          used={sub.usage.customers}
          limit={sub.limits.customerLimit}
        />
        <UsageCard
          icon={FileText}
          label="Active Invoices"
          used={sub.usage.activeInvoices}
          limit={sub.limits.invoiceLimit}
          sub="Paid and cancelled invoices don't count"
        />
        <UsageCard
          icon={Sparkles}
          label="AI Requests (this month)"
          used={sub.usage.aiThisMonth}
          limit={sub.limits.aiMonthlyAllowance}
          unavailable={aiBlocked}
        />
      </div>

      <Card>
        <CardHeader>
          <h2 className="font-semibold text-ink">Billing history</h2>
        </CardHeader>
        {sub.billingHistory.length === 0 ? (
          <CardBody>
            <p className="text-sm text-ink-soft">
              No billing history yet{sub.planKey !== "FREE" ? " — your plan was activated manually by our team; self-serve receipts will appear here once online payments are enabled." : "."}
            </p>
          </CardBody>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {sub.billingHistory.map((b) => (
                  <tr key={b.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 text-ink-soft">
                      {new Date(b.createdAt).toLocaleDateString("en-IN", { year: "numeric", month: "short", day: "numeric" })}
                    </td>
                    <td className="px-4 py-3 text-ink">{planName(b.planKey)}</td>
                    <td className="px-4 py-3 text-ink">₹{b.amountInr.toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3 text-ink-soft">{b.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <h2 className="font-semibold text-ink">Need a higher volume or custom workflow?</h2>
          <CreditCard className="h-4 w-4 text-ink-soft" />
        </CardHeader>
        <CardBody>
          <p className="text-sm text-ink-soft">
            The Custom plan covers higher customer/invoice volumes, a custom AI allowance, multiple
            teams, custom workflows and dedicated onboarding.
          </p>
          <Button href="/contact" variant="outline" size="sm" className="mt-3">
            Contact Sales
          </Button>
        </CardBody>
      </Card>

      <Modal open={downgradeTarget !== null} onClose={() => setDowngradeTarget(null)} title="Confirm downgrade">
        {downgradeTarget && (
          <div className="space-y-4">
            <p className="text-sm text-ink-soft">
              Downgrade from <strong className="text-ink">{planName(sub.planKey)}</strong> to{" "}
              <strong className="text-ink">{planName(downgradeTarget)}</strong>?
            </p>
            {(sub.usage.customers > PLAN_CATALOG[downgradeTarget as Exclude<PlanKey, "CUSTOM">].customerLimit ||
              sub.usage.activeInvoices > PLAN_CATALOG[downgradeTarget as Exclude<PlanKey, "CUSTOM">].invoiceLimit) && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-warning">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Your current usage already exceeds {planName(downgradeTarget)}&rsquo;s limits. Nothing
                  will be deleted, but you won&rsquo;t be able to add new customers or invoices until
                  you&rsquo;re back within the new limits or upgrade again.
                </span>
              </div>
            )}
            {downgradeError && <p className="text-sm text-error">{downgradeError}</p>}
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setDowngradeTarget(null)}>
                Cancel
              </Button>
              <Button size="sm" disabled={downgrading} onClick={confirmDowngrade}>
                {downgrading ? "Changing…" : "Confirm downgrade"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function UsageCard({
  icon: Icon,
  label,
  used,
  limit,
  sub,
  unavailable,
}: {
  icon: typeof Users;
  label: string;
  used: number;
  limit: number;
  sub?: string;
  unavailable?: boolean;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const over = used > limit;
  const barColor = over ? "bg-error" : pct >= 80 ? "bg-warning" : "bg-blue";

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">{label}</p>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-light text-blue">
          <Icon className="h-4 w-4" />
        </span>
      </div>
      {unavailable ? (
        <p className="mt-3 text-sm text-ink-soft">Not available on your plan</p>
      ) : (
        <>
          <p className="mt-2 text-2xl font-bold text-ink">
            {used} <span className="text-base font-normal text-ink-soft">/ {limit}</span>
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-bg">
            <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
          </div>
          {sub && <p className="mt-1.5 text-xs text-ink-soft">{sub}</p>}
        </>
      )}
    </Card>
  );
}
