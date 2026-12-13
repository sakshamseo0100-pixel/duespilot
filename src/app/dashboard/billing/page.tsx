"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, Check, CreditCard, Sparkles, Users, FileText, Loader2 } from "lucide-react";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";
import { PLAN_CATALOG, PLAN_ORDER, CUSTOM_PLAN_DISPLAY, type PlanKey } from "@/lib/plans";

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

const PLAN_RANK: Record<PlanKey, number> = { FREE: 0, STARTER: 1, GROWTH: 2, CUSTOM: 3 };

// Customer-facing billing only ever offers a move UP from the plan the org
// is on today — see /api/subscription for the backend side of that same
// rule. This is the single place that decides which plans are "eligible":
// everything above the org's current rank, in order.
function eligibleUpgrades(current: PlanKey): PlanKey[] {
  return PLAN_ORDER.filter((p) => PLAN_RANK[p] > PLAN_RANK[current]);
}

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
  const upgrades = eligibleUpgrades(sub.planKey);
  const overCustomerLimit = sub.usage.customers > sub.limits.customerLimit;
  const overInvoiceLimit = sub.usage.activeInvoices > sub.limits.invoiceLimit;
  const aiBlocked = sub.limits.aiAccess === "NONE";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Plan &amp; Billing</h1>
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
            <h2 className="mt-1 text-lg font-bold text-ink">{planName(sub.planKey)}</h2>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold text-ink">{planPrice(sub.planKey)}</p>
            <p className="text-xs text-ink-soft">
              Next billing date: {sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).toLocaleDateString("en-IN", { year: "numeric", month: "short", day: "numeric" }) : "—"}
            </p>
          </div>
        </CardHeader>
        <CardBody className="flex flex-wrap gap-3">
          <Button href="/pricing" variant="outline" size="sm">
            View Pricing
          </Button>
        </CardBody>
      </Card>

      {upgrades.length > 0 ? (
        <div>
          <h2 className="mb-3 text-sm font-semibold text-ink">
            {sub.planKey === "FREE" ? "Available upgrades" : "Upgrade your plan"}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {upgrades.map((p) =>
              p === "CUSTOM" ? (
                <CustomUpgradeCard key={p} />
              ) : (
                <UpgradePlanCard key={p} plan={PLAN_CATALOG[p]} canManage={canManage} />
              )
            )}
          </div>
        </div>
      ) : (
        <Card>
          <CardHeader className="flex items-center justify-between">
            <h2 className="font-semibold text-ink">You&rsquo;re on our top plan</h2>
            <CreditCard className="h-4 w-4 text-ink-soft" />
          </CardHeader>
          <CardBody>
            <p className="text-sm text-ink-soft">
              Need a higher limit, a different AI allowance, or another change to your Custom plan?
              Our team handles that directly.
            </p>
            {canManage && (
              <Button href="/contact" variant="outline" size="sm" className="mt-3">
                Contact Us
              </Button>
            )}
          </CardBody>
        </Card>
      )}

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

    </div>
  );
}

function UpgradePlanCard({
  plan,
  canManage,
}: {
  plan: (typeof PLAN_CATALOG)[Exclude<PlanKey, "CUSTOM">];
  canManage: boolean;
}) {
  return (
    <Card className="flex flex-col p-5">
      <p className="text-sm font-semibold text-ink">{plan.name}</p>
      <p className="mt-1 text-xl font-bold text-ink">
        ₹{plan.priceMonthlyInr.toLocaleString("en-IN")}
        <span className="text-sm font-normal text-ink-soft">/month</span>
      </p>
      <p className="mt-1 text-xs text-ink-soft">
        {plan.customerLimit} customers · {plan.invoiceLimit} invoices
      </p>
      <ul className="mt-3 flex-1 space-y-1.5">
        {plan.features.slice(0, 4).map((f) => (
          <li key={f} className="flex items-start gap-1.5 text-xs text-ink-soft">
            <Check className="mt-0.5 h-3 w-3 shrink-0 text-blue" /> {f}
          </li>
        ))}
      </ul>
      {canManage && (
        <Button href="/contact" variant="primary" size="sm" className="mt-4">
          Upgrade to {plan.name} <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      )}
    </Card>
  );
}

function CustomUpgradeCard() {
  return (
    <Card className="flex flex-col border-blue/30 bg-blue-light/30 p-5">
      <p className="text-sm font-semibold text-ink">{CUSTOM_PLAN_DISPLAY.name}</p>
      <p className="mt-1 text-xl font-bold text-ink">
        From ₹{CUSTOM_PLAN_DISPLAY.fromPriceMonthlyInr.toLocaleString("en-IN")}
        <span className="text-sm font-normal text-ink-soft">/month</span>
      </p>
      <p className="mt-1 text-xs text-ink-soft">
        From {CUSTOM_PLAN_DISPLAY.fromCustomerLimit} customers · {CUSTOM_PLAN_DISPLAY.fromInvoiceLimit}{" "}
        invoices
      </p>
      <ul className="mt-3 flex-1 space-y-1.5">
        {CUSTOM_PLAN_DISPLAY.features.slice(0, 4).map((f) => (
          <li key={f} className="flex items-start gap-1.5 text-xs text-ink-soft">
            <Check className="mt-0.5 h-3 w-3 shrink-0 text-blue" /> {f}
          </li>
        ))}
      </ul>
      <Button href="/contact" variant="primary" size="sm" className="mt-4">
        Contact Sales <ArrowRight className="h-3.5 w-3.5" />
      </Button>
    </Card>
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
