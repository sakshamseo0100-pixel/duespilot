"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, X } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { api, type CustomerRow, type InvoiceRow, type TeamUserRow } from "@/lib/api-client";

const DISMISS_KEY = "duespilot_onboarding_dismissed";

type Step = {
  key: string;
  label: string;
  desc: string;
  href: string;
  done: boolean;
};

// A brand-new signup lands on a completely empty dashboard with no guidance.
// This shows a simple first-run checklist until the org has real data, then
// gets out of the way for good.
export function OnboardingChecklist() {
  const [loading, setLoading] = useState(true);
  const [dismissed, setDismissed] = useState(true); // default hidden until we know state, avoids a flash
  const [steps, setSteps] = useState<Step[] | null>(null);

  useEffect(() => {
    const wasDismissed = typeof window !== "undefined" && window.localStorage.getItem(DISMISS_KEY) === "1";

    Promise.all([
      api.get<CustomerRow[]>("/api/customers"),
      api.get<InvoiceRow[]>("/api/invoices"),
      api.get<{ users: TeamUserRow[] }>("/api/team"),
    ])
      .then(([customers, invoices, team]) => {
        const hasCustomer = customers.length > 0;
        const hasInvoice = invoices.length > 0;
        const hasTeammate = team.users.length > 1;

        const allDone = hasCustomer && hasInvoice;
        setDismissed(wasDismissed || allDone);

        setSteps([
          {
            key: "customer",
            label: "Add your first customer",
            desc: "Who do you need to collect payment from?",
            href: "/dashboard/customers",
            done: hasCustomer,
          },
          {
            key: "invoice",
            label: "Create your first invoice",
            desc: "Raise an invoice against that customer.",
            href: "/dashboard/invoices",
            done: hasInvoice,
          },
          {
            key: "team",
            label: "Invite a teammate (optional)",
            desc: "Bring in your accounts or finance team.",
            href: "/dashboard/team",
            done: hasTeammate,
          },
        ]);
      })
      .finally(() => setLoading(false));
  }, []);

  function dismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // localStorage can throw in some contexts — dismissal just won't persist
    }
  }

  if (loading || dismissed || !steps) return null;

  const doneCount = steps.filter((s) => s.done).length;

  return (
    <Card className="relative border-blue/20 bg-blue-light/40">
      <button
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute right-3 top-3 text-ink-soft hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
      <CardHeader>
        <h2 className="font-semibold text-ink">Get started with DuesPilot</h2>
        <p className="mt-0.5 text-xs text-ink-soft">{doneCount} of {steps.length} done</p>
      </CardHeader>
      <div className="grid gap-3 px-4 pb-4 sm:grid-cols-3">
        {steps.map((s) => (
          <Link
            key={s.key}
            href={s.href}
            className="flex items-start gap-2.5 rounded-lg border border-border bg-surface p-3 transition hover:border-blue/40"
          >
            {s.done ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
            ) : (
              <Circle className="mt-0.5 h-4 w-4 shrink-0 text-ink-soft" />
            )}
            <div className="min-w-0">
              <p className={`text-sm font-medium ${s.done ? "text-ink-soft line-through" : "text-ink"}`}>{s.label}</p>
              <p className="text-xs text-ink-soft">{s.desc}</p>
            </div>
          </Link>
        ))}
      </div>
    </Card>
  );
}
