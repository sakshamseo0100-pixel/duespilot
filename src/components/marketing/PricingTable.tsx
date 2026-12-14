import Link from "next/link";
import { Check, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PLAN_CATALOG, CUSTOM_PLAN_DISPLAY } from "@/lib/plans";

const CARDS = [
  { ...PLAN_CATALOG.FREE, cta: "Start Free", href: "/signup", highlighted: false },
  { ...PLAN_CATALOG.STARTER, cta: "Get Started", href: "/signup", highlighted: false },
  { ...PLAN_CATALOG.GROWTH, cta: "Get Started", href: "/signup", highlighted: true },
  {
    key: "CUSTOM" as const,
    name: CUSTOM_PLAN_DISPLAY.name,
    tagline: CUSTOM_PLAN_DISPLAY.tagline,
    priceMonthlyInr: CUSTOM_PLAN_DISPLAY.fromPriceMonthlyInr as number | null,
    pricePrefix: "From ",
    support: CUSTOM_PLAN_DISPLAY.support,
    cta: "Talk to us",
    href: "/contact",
    highlighted: false,
  },
];

type CellValue = string | boolean;

const ROWS: { label: string; values: [CellValue, CellValue, CellValue, CellValue] }[] = [
  {
    label: "Customer limit",
    values: [
      `${PLAN_CATALOG.FREE.customerLimit}`,
      `${PLAN_CATALOG.STARTER.customerLimit}`,
      `${PLAN_CATALOG.GROWTH.customerLimit}`,
      `${CUSTOM_PLAN_DISPLAY.fromCustomerLimit}+`,
    ],
  },
  {
    label: "Active invoice limit",
    values: [
      `${PLAN_CATALOG.FREE.invoiceLimit}`,
      `${PLAN_CATALOG.STARTER.invoiceLimit}`,
      `${PLAN_CATALOG.GROWTH.invoiceLimit}`,
      `${CUSTOM_PLAN_DISPLAY.fromInvoiceLimit}+`,
    ],
  },
  { label: "Customer & invoice management", values: [true, true, true, true] },
  { label: "Manual payment recording", values: [true, true, true, true] },
  { label: "Customer risk score", values: [true, true, true, true] },
  { label: "Credit exposure & approaching-limit warning", values: [true, true, true, true] },
  { label: "Import customers from any file or platform", values: [true, true, true, true] },
  { label: "Team roles & permissions", values: [true, true, true, true] },
  { label: "Full Customer 360 profile", values: [true, true, true, true] },
  { label: "Follow-up management", values: [true, true, true, true] },
  { label: "Ageing reports", values: ["Basic", "Basic", "Advanced", "Advanced"] },
  { label: "WhatsApp payment reminders", values: [true, true, true, true] },
  { label: "Bank statement import & reconciliation", values: [true, true, true, true] },
  { label: "AI insights", values: ["Limited (10/mo)", "Limited (50/mo)", "Full (500/mo fair-use)", "Custom allowance"] },
  { label: "Custom fields & saved views", values: [false, false, true, true] },
  { label: "Customer payment behaviour insights", values: [false, false, true, true] },
  { label: "Expected collection & cash flow forecast", values: [false, false, true, true] },
  { label: "AI-grounded collection priority take", values: [false, false, true, true] },
  { label: "Broken payment commitment detection", values: [false, false, true, true] },
  { label: "Advanced analytics & concentration risk", values: [false, false, true, true] },
  { label: "Disputes management", values: [false, false, true, true] },
  { label: "Collections worklist", values: [false, false, true, true] },
  { label: "Public API & outbound webhooks", values: [false, false, true, true] },
  { label: "One-click CRM connect (HubSpot, Zoho)", values: [false, false, true, true] },
  { label: "Legal notice generator", values: [false, false, true, true] },
  { label: "Custom workflows / integrations", values: [false, false, false, true] },
  { label: "Dedicated onboarding", values: [false, false, false, true] },
  {
    label: "Customer support",
    values: ["Standard", "Standard", "Standard", "Customised"],
  },
];

function Cell({ value }: { value: CellValue }) {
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
  return (
    <div>
      <div className="grid gap-6 lg:grid-cols-4">
        {CARDS.map((p) => (
          <Card key={p.name} className={cn("relative flex flex-col p-6", p.highlighted && "border-blue ring-2 ring-blue/20")}>
            {p.highlighted && (
              <span className="absolute -top-3 left-6 rounded-full bg-blue px-3 py-1 text-xs font-semibold text-white">
                Most popular
              </span>
            )}
            <h3 className="text-lg font-bold text-navy">{p.name}</h3>
            <p className="mt-1 min-h-[2.5rem] text-xs text-ink-soft">{p.tagline}</p>
            {p.priceMonthlyInr === null ? (
              <p className="mt-3 text-xl font-bold text-ink">Custom pricing</p>
            ) : p.priceMonthlyInr === 0 ? (
              <p className="mt-3 text-3xl font-bold text-ink">Free</p>
            ) : (
              <p className="mt-3 text-3xl font-bold text-ink">
                {"pricePrefix" in p && <span className="text-base font-medium text-ink-soft">{p.pricePrefix}</span>}
                ₹{p.priceMonthlyInr.toLocaleString("en-IN")}
                <span className="text-sm font-medium text-ink-soft">/month</span>
              </p>
            )}
            <p className="mt-2 text-xs text-ink-soft">
              {"customerLimit" in p
                ? `Up to ${p.customerLimit} customers · ${p.invoiceLimit} active invoices`
                : p.key === "CUSTOM"
                ? `From ${CUSTOM_PLAN_DISPLAY.fromCustomerLimit} customers · ${CUSTOM_PLAN_DISPLAY.fromInvoiceLimit} active invoices`
                : "Custom customer & invoice limits"}
            </p>
            <Button
              href={p.href}
              variant={p.highlighted ? "primary" : "outline"}
              className="mt-5 w-full"
            >
              {p.cta}
            </Button>
            <p className="mt-3 text-[11px] text-ink-soft">{p.support}</p>
          </Card>
        ))}
      </div>

      <p className="mt-6 text-center text-xs text-ink-soft">
        Starting on Free costs nothing and needs no payment details.{" "}
        <Link href="/signup" className="font-semibold text-blue hover:underline">
          Start free
        </Link>{" "}
        and upgrade from inside your dashboard whenever you&rsquo;re ready.
      </p>

      <div className="mt-14 overflow-x-auto rounded-2xl border border-border bg-white">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-border bg-bg/60">
              <th className="px-5 py-3 text-left font-semibold text-ink">Feature</th>
              {CARDS.map((p) => (
                <th key={p.name} className="px-5 py-3 text-center font-semibold text-navy">
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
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
    </div>
  );
}
