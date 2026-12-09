export type SolutionContent = {
  slug: string;
  industry: string;
  heading: string;
  intro: string;
  challenges: string[];
  howDuesPilotHelps: string[];
  features: string[];
  workflow: { step: string; detail: string }[];
};

export const solutions: SolutionContent[] = [
  {
    slug: "manufacturers",
    industry: "Manufacturers",
    heading: "Receivables Management for Manufacturers",
    intro:
      "Manufacturers selling to dealers and distributors on credit terms often carry large, ageing receivables across a wide customer base — with limited visibility until month-end.",
    challenges: [
      "Dealers and distributors routinely delay payment beyond agreed credit periods",
      "Production and dispatch teams have no visibility into which customers are overdue",
      "Credit limits are tracked manually and inconsistently enforced",
      "Rate and quantity disputes on large orders stall payment for weeks",
    ],
    howDuesPilotHelps: [
      "Centralise every dealer and distributor invoice with live outstanding balances",
      "Flag customers approaching or exceeding informal credit limits based on outstanding amount",
      "Run structured follow-ups before and after due dates",
      "Track disputes on bulk orders through to resolution with full documentation",
    ],
    features: ["Invoice Management", "Receivables Analytics", "Dispute Management", "Payment Reminder Management"],
    workflow: [
      { step: "Dispatch & invoice", detail: "Invoice is raised and imported into DuesPilot against the dealer's account." },
      { step: "Credit monitoring", detail: "Outstanding balance updates automatically as new invoices are added." },
      { step: "Follow-up", detail: "Reminders go out as the due date approaches, then escalate if overdue." },
      { step: "Resolution", detail: "Payment is recorded, or a dispute is logged and tracked to closure." },
    ],
  },
  {
    slug: "distributors",
    industry: "Industrial Distributors",
    heading: "Receivables Management for Industrial Distributors",
    intro:
      "Distributors manage a high volume of recurring, relatively small invoices across many customers — making manual tracking in spreadsheets especially error-prone.",
    challenges: [
      "Hundreds of small invoices across dozens of recurring customers each month",
      "Follow-ups are inconsistent — some customers get chased, others are missed entirely",
      "No easy way to see which customers are chronically slow to pay",
      "Partial payments against multiple open invoices are hard to reconcile manually",
    ],
    howDuesPilotHelps: [
      "Bulk-import recurring invoices from Excel/CSV every billing cycle",
      "Apply consistent reminder schedules across the entire customer base",
      "Surface a ranked list of the most overdue, highest-value customers",
      "Reconcile partial payments against the correct invoices automatically",
    ],
    features: ["Invoice Management", "Payment Reconciliation", "Receivables Analytics"],
    workflow: [
      { step: "Monthly import", detail: "New invoices for the billing cycle are imported in bulk." },
      { step: "Ageing review", detail: "The ageing dashboard highlights which customers are slipping into overdue." },
      { step: "Reminder run", detail: "Reminders are scheduled for the full overdue list in one batch." },
      { step: "Reconciliation", detail: "Incoming payments are matched and remaining balances recalculated." },
    ],
  },
  {
    slug: "wholesalers",
    industry: "B2B Wholesalers",
    heading: "Receivables Management for Wholesalers",
    intro:
      "Wholesale businesses often extend credit to a large number of smaller retail and trade customers, where the cost of chasing each invoice individually adds up quickly.",
    challenges: [
      "Large customer base with small average invoice value makes manual follow-up inefficient",
      "No structured way to prioritise which customers to call first",
      "Promises to pay are tracked informally and often forgotten",
      "Month-end reporting to the business owner takes significant manual effort",
    ],
    howDuesPilotHelps: [
      "Organise the entire customer base with clear outstanding and overdue visibility",
      "Prioritise the follow-up queue by overdue amount and days overdue",
      "Track promise-to-pay dates and flag broken promises automatically",
      "Generate ready-to-share outstanding and ageing reports for the owner",
    ],
    features: ["Payment Reminder Management", "Receivables Analytics", "Customer Management"],
    workflow: [
      { step: "Daily queue", detail: "The follow-up queue is refreshed each morning based on due dates." },
      { step: "Prioritised calls", detail: "High-value, high-urgency accounts are surfaced first." },
      { step: "Promise tracking", detail: "Promise-to-pay dates are logged and checked automatically." },
      { step: "Owner report", detail: "A one-page outstanding summary is ready whenever it's needed." },
    ],
  },
  {
    slug: "industrial-suppliers",
    industry: "Industrial Suppliers",
    heading: "Receivables Management for Industrial & Electrical Suppliers",
    intro:
      "Electrical equipment and industrial machinery suppliers typically deal with longer payment cycles, larger invoice values, and more frequent rate or specification disputes.",
    challenges: [
      "Longer payment cycles (45-60 days) make ageing harder to track manually",
      "Larger invoice values mean a single overdue account can significantly affect cash flow visibility",
      "Specification and rate disputes are common on technical orders",
      "Multiple stakeholders (sales, accounts, dispatch) need visibility into the same invoice",
    ],
    howDuesPilotHelps: [
      "Track longer payment-term invoices with clear ageing buckets suited to 45-60 day cycles",
      "Give sales and accounts shared visibility into high-value overdue accounts",
      "Document technical disputes with supporting files and resolution notes",
      "Role-based access so each team sees what's relevant to them",
    ],
    features: ["Invoice Management", "Dispute Management", "Customer Management", "Receivables Analytics"],
    workflow: [
      { step: "Order & invoice", detail: "Invoice is logged with the agreed payment term (often 45-60 days)." },
      { step: "Shared visibility", detail: "Sales and accounts both see the live status of the account." },
      { step: "Dispute handling", detail: "Any technical or rate dispute is logged with documentation." },
      { step: "Collection", detail: "Reminders and reconciliation proceed once the dispute is resolved." },
    ],
  },
];
