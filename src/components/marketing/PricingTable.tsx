"use client";

import { useState } from "react";
import { Check, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

const plans = [
  {
    name: "Starter",
    price: "₹3,999",
    desc: "For small businesses getting started with organised receivables.",
  },
  {
    name: "Growth",
    price: "₹7,999",
    desc: "For growing businesses with a larger, recurring customer base.",
    highlighted: true,
  },
  {
    name: "Business",
    price: "₹14,999",
    desc: "For established businesses that want managed operational support.",
  },
];

const rows: { label: string; values: [string | boolean, string | boolean, string | boolean] }[] = [
  { label: "Active invoice limit", values: ["Up to 150", "Up to 500", "Unlimited*"] },
  { label: "Users included", values: ["2", "5", "Unlimited"] },
  { label: "Invoice management dashboard", values: [true, true, true] },
  { label: "Receivables analytics & ageing", values: ["Core", "Advanced", "Advanced + custom"] },
  { label: "Email reminders", values: [true, true, true] },
  { label: "WhatsApp-ready reminders", values: [false, true, true] },
  { label: "Payment reconciliation", values: ["Manual", "Manual + support", "Manual + priority support"] },
  { label: "Dispute management", values: [false, true, true] },
  { label: "Customer management", values: [true, true, true] },
  { label: "Exportable reports", values: [true, true, true] },
  { label: "Managed services availability", values: [false, "Add-on", "Included (scoped)"] },
  { label: "Customer support", values: ["Standard (email)", "Priority (email + call)", "Dedicated account support"] },
];

function Cell({ value }: { value: string | boolean }) {
  if (typeof value === "boolean") {
    return value ? (
      <Check className="mx-auto h-4 w-4 text-teal" />
    ) : (
      <Minus className="mx-auto h-4 w-4 text-ink-soft/40" />
    );
  }
  return <span className="text-xs text-ink">{value}</span>;
}

export function PricingTable() {
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");

  return (
    <div>
      <div className="mx-auto mb-10 flex w-fit items-center gap-1 rounded-full border border-border bg-white p-1">
        {(["monthly", "annual"] as const).map((b) => (
          <button
            key={b}
            onClick={() => setBilling(b)}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-medium capitalize transition-colors",
              billing === b ? "bg-navy text-white" : "text-ink-soft hover:text-navy"
            )}
          >
            {b}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {plans.map((p) => (
          <Card key={p.name} className={cn("relative p-7", p.highlighted && "border-blue ring-2 ring-blue/20")}>
            {p.highlighted && (
              <span className="absolute -top-3 left-7 rounded-full bg-blue px-3 py-1 text-xs font-semibold text-white">
                Most popular
              </span>
            )}
            <h3 className="text-lg font-bold text-navy">{p.name}</h3>
            {billing === "monthly" ? (
              <p className="mt-3 text-3xl font-bold text-ink">
                {p.price}
                <span className="text-sm font-medium text-ink-soft">/month</span>
              </p>
            ) : (
              <p className="mt-3 text-lg font-semibold text-ink-soft">
                Annual billing — <Button href="/contact" variant="link">talk to us for pricing</Button>
              </p>
            )}
            <p className="mt-2 text-sm text-ink-soft">{p.desc}</p>
            <Button href="/contact" variant={p.highlighted ? "primary" : "outline"} className="mt-6 w-full">
              Get Started
            </Button>
          </Card>
        ))}
      </div>

      <div className="mt-14 overflow-x-auto rounded-2xl border border-border bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border bg-bg/60">
              <th className="px-5 py-3 text-left font-semibold text-ink">Feature</th>
              {plans.map((p) => (
                <th key={p.name} className="px-5 py-3 text-center font-semibold text-navy">
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-border last:border-0">
                <td className="px-5 py-3 text-ink-soft">{row.label}</td>
                {row.values.map((v, i) => (
                  <td key={i} className="px-5 py-3 text-center">
                    <Cell value={v} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-ink-soft">
        *Business plan invoice volume is unlimited within fair-use limits agreed during onboarding.
      </p>
    </div>
  );
}
