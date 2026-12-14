// Single source of truth for DuesPilot's subscription plans. Every place
// that needs to know a plan's limits or features — enforcement checks, the
// pricing page, the dashboard billing page — reads from here, so the three
// can never drift out of sync with each other.
//
// CUSTOM is not a catalog entry with fixed numbers: its limits are
// negotiated per organization and stored directly on that organization's
// organization_subscriptions row (customCustomerLimit / customInvoiceLimit /
// customAiMonthlyAllowance). See src/lib/subscription.ts for how the two are
// merged into one effective set of limits.

export type PlanKey = "FREE" | "STARTER" | "GROWTH" | "CUSTOM";
export type AiAccessLevel = "NONE" | "LIMITED" | "FULL" | "CUSTOM";

export type CatalogPlan = {
  key: Exclude<PlanKey, "CUSTOM">;
  name: string;
  tagline: string;
  priceMonthlyInr: number;
  customerLimit: number;
  invoiceLimit: number;
  aiAccess: AiAccessLevel;
  aiMonthlyAllowance: number; // requests/month; 0 when aiAccess is NONE
  support: string;
  features: string[];
};

export const PLAN_ORDER: PlanKey[] = ["FREE", "STARTER", "GROWTH", "CUSTOM"];

export const PLAN_CATALOG: Record<Exclude<PlanKey, "CUSTOM">, CatalogPlan> = {
  FREE: {
    key: "FREE",
    name: "Free",
    tagline: "For new users exploring DuesPilot.",
    priceMonthlyInr: 0,
    customerLimit: 10,
    invoiceLimit: 10,
    aiAccess: "LIMITED",
    aiMonthlyAllowance: 10,
    support: "Standard support",
    features: [
      "Basic dashboard",
      "Customer management",
      "Full Customer 360 profile",
      "Invoice management",
      "Manual payment recording",
      "Basic outstanding balance tracking",
      "Basic invoice status management",
      "Customer risk score (basic)",
      "Credit exposure tracking & approaching-limit warning",
      "Import customers from any file or platform",
      "Follow-up management",
      "Basic ageing reports",
      "WhatsApp payment reminders",
      "Bank statement import & reconciliation",
      "Limited AI insights (10 questions/month)",
    ],
  },
  STARTER: {
    key: "STARTER",
    name: "Starter",
    tagline: "For small businesses getting organized.",
    priceMonthlyInr: 999,
    customerLimit: 50,
    invoiceLimit: 50,
    aiAccess: "LIMITED",
    aiMonthlyAllowance: 50,
    support: "Standard support",
    features: [
      "Everything in Free",
      "Full Customer 360 profile",
      "Invoice and payment management",
      "Follow-up management",
      "Payment commitment tracking",
      "Basic receivables analytics",
      "Ageing reports",
      "WhatsApp payment reminders",
      "Bank statement import & reconciliation",
      "Limited AI insights (50 questions/month)",
    ],
  },
  GROWTH: {
    key: "GROWTH",
    name: "Growth",
    tagline: "For growing businesses that need the full picture.",
    priceMonthlyInr: 2499,
    customerLimit: 100,
    invoiceLimit: 100,
    aiAccess: "FULL",
    aiMonthlyAllowance: 500,
    support: "Standard support",
    features: [
      "Everything in Starter",
      "Full AI insights and recommendations",
      "Custom fields & saved views",
      "Advanced analytics",
      "Customer payment behaviour insights",
      "Expected collection & cash flow forecast",
      "AI-grounded collection priority take",
      "Advanced ageing reports",
      "Broken payment commitment detection",
      "Advanced follow-up workflows",
      "Advanced customer intelligence",
      "Disputes management",
      "Collections worklist",
      "One-click CRM connect (HubSpot, Zoho)",
      "Public API & outbound webhooks",
      "Legal notice generator",
      "Tally / Busy ERP export",
      "Full platform feature access",
    ],
  },
};

export const CUSTOM_PLAN_DISPLAY = {
  key: "CUSTOM" as const,
  name: "Custom",
  tagline: "For 100+ customers. Published starting price — not a mystery quote.",
  // Buyers above the Growth cap told us plainly that "custom plan, price not
  // published" reads as "expensive" and stops them evaluating at all. So the
  // tier now carries a real published starting price and the volume it
  // covers; anything beyond that band is still quoted, but nobody has to
  // book a call just to find out the starting number.
  fromPriceMonthlyInr: 4999,
  fromCustomerLimit: 300,
  fromInvoiceLimit: 300,
  support: "Customised support arrangements",
  features: [
    "From 300 customers and 300 active invoices",
    "Higher volumes quoted on the same published rate card",
    "All available platform features",
    "Custom AI usage allowance",
    "Multiple users and teams",
    "Custom workflows",
    "Custom integrations where technically feasible",
    "Dedicated onboarding",
    "Custom support arrangements",
  ],
};

export function nextPlanAbove(plan: PlanKey): Exclude<PlanKey, "FREE"> | null {
  if (plan === "FREE") return "STARTER";
  if (plan === "STARTER") return "GROWTH";
  if (plan === "GROWTH") return "CUSTOM";
  return null; // already CUSTOM — nothing higher to suggest
}

export function planDisplayName(plan: PlanKey): string {
  if (plan === "CUSTOM") return CUSTOM_PLAN_DISPLAY.name;
  return PLAN_CATALOG[plan].name;
}

// Closed set of individually grantable features for the Super Admin "Grant
// Access" tool (src/app/admin/businesses/[id]). Two of these are already
// enforced server-side through other mechanisms (AI access is gated by
// aiAccess/aiMonthlyAllowance, not this list) — ADVANCED_ANALYTICS gates a
// real, distinct section of the Reports page. The rest are modeled, stored,
// granted and expired correctly, and show up on the org's own billing page,
// but have no separate basic/advanced code path to restrict yet, so
// granting them does not change product behaviour today. enforced: false is
// an honest marker of that gap, not a bug — see the Super Admin build's
// final report for the plan to close it feature by feature.
export type FeatureKey =
  | "ADVANCED_ANALYTICS"
  | "ADVANCED_REPORTS"
  | "CUSTOMER_INTELLIGENCE"
  | "FOLLOWUP_AUTOMATION"
  | "ADVANCED_INVOICE_MANAGEMENT"
  | "CUSTOM_FIELDS"
  | "WHATSAPP_REMINDERS"
  | "BANK_RECONCILIATION"
  | "DISPUTES_MANAGEMENT"
  | "COLLECTIONS_WORKLIST"
  | "DEVELOPER_API"
  | "CRM_INTEGRATIONS"
  | "LEGAL_NOTICE"
  | "ERP_EXPORT";

export const FEATURE_CATALOG: Record<FeatureKey, { label: string; description: string; enforced: boolean }> = {
  CUSTOM_FIELDS: {
    label: "Custom fields & saved views",
    description:
      "Track your own fields on customers and invoices, filter on them, and save a filter set as a named view.",
    enforced: true,
  },
  ADVANCED_ANALYTICS: {
    label: "Advanced analytics",
    description: "Customer concentration & risk-distribution breakdown on the Reports page.",
    enforced: true,
  },
  ADVANCED_REPORTS: {
    label: "Advanced reports",
    description: "Extended ageing and receivables reporting.",
    enforced: false,
  },
  CUSTOMER_INTELLIGENCE: {
    label: "Customer intelligence",
    description: "Customer payment-behaviour insights.",
    enforced: true,
  },
  FOLLOWUP_AUTOMATION: {
    label: "Follow-up automation",
    description: "Automated follow-up workflows.",
    enforced: false,
  },
  ADVANCED_INVOICE_MANAGEMENT: {
    label: "Advanced invoice management",
    description: "Extended invoice workflow tooling.",
    enforced: false,
  },
  WHATSAPP_REMINDERS: {
    label: "WhatsApp payment reminders",
    description: "Send payment reminders and digests to customers over WhatsApp, not just email.",
    enforced: true,
  },
  BANK_RECONCILIATION: {
    label: "Bank statement import & reconciliation",
    description: "Upload a bank statement and auto-match incoming payments against open invoices.",
    enforced: true,
  },
  DISPUTES_MANAGEMENT: {
    label: "Disputes management",
    description: "Log, track and resolve customer-raised invoice disputes.",
    enforced: true,
  },
  COLLECTIONS_WORKLIST: {
    label: "Collections worklist",
    description: "A prioritised, actionable worklist of overdue accounts to work through.",
    enforced: true,
  },
  DEVELOPER_API: {
    label: "Public API & outbound webhooks",
    description: "Create API keys and outbound webhook subscriptions to integrate DuesPilot with other systems.",
    enforced: true,
  },
  CRM_INTEGRATIONS: {
    label: "CRM connect & inbound integrations",
    description: "One-click OAuth connect to HubSpot/Zoho and inbound webhook endpoints for other platforms.",
    enforced: true,
  },
  LEGAL_NOTICE: {
    label: "Legal notice generator",
    description:
      "Generate a formal, print-ready payment demand notice for a customer's overdue invoices, with a disclaimer that it is a template, not legal advice.",
    enforced: true,
  },
  ERP_EXPORT: {
    label: "Tally / Busy export",
    description:
      "Download your customers, invoices and payments as a Tally-compatible XML file or a Busy-compatible Excel file, ready to import into your own accounting software.",
    enforced: true,
  },
};

export const FEATURE_KEYS: FeatureKey[] = Object.keys(FEATURE_CATALOG) as FeatureKey[];
