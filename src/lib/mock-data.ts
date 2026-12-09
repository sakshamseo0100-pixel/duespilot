// ---------------------------------------------------------------------------
// DEMO / ILLUSTRATIVE DATA ONLY
// Everything in this file is synthetic sample data generated for product
// demonstration purposes. No real customers, invoices or payments are
// represented. Used to power the marketing dashboard previews and the
// interactive dashboard prototype under /dashboard.
// ---------------------------------------------------------------------------

export type InvoiceStatus =
  | "Paid"
  | "Partially Paid"
  | "Unpaid"
  | "Overdue"
  | "Disputed"
  | "Cancelled";

export type Customer = {
  id: string;
  name: string;
  company: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  industry: string;
  paymentTermsDays: number;
  notes: string;
};

export type Invoice = {
  id: string;
  invoiceNumber: string;
  customerId: string;
  invoiceDate: string; // ISO
  dueDate: string; // ISO
  amount: number;
  paidAmount: number;
  status: InvoiceStatus;
};

export type FollowUp = {
  id: string;
  customerId: string;
  invoiceId: string;
  priority: "High" | "Medium" | "Low";
  channel: "Email" | "WhatsApp" | "Phone Call";
  status: "Scheduled" | "Sent" | "Responded" | "No Response" | "Promise to Pay";
  promiseToPayDate: string | null;
  nextAction: string;
  lastContact: string;
};

export type Dispute = {
  id: string;
  invoiceId: string;
  customerId: string;
  category:
    | "Quantity Mismatch"
    | "Quality Issue"
    | "Rate Difference"
    | "Duplicate Billing"
    | "Damaged Goods"
    | "Short Delivery";
  description: string;
  assignedTo: string;
  status: "Open" | "Under Review" | "Awaiting Customer" | "Resolved" | "Rejected";
  raisedDate: string;
  nextActionDate: string | null;
  resolutionNotes: string | null;
};

export type PaymentRecord = {
  id: string;
  invoiceId: string;
  customerId: string;
  referenceNumber: string;
  amount: number;
  date: string;
  method: "NEFT" | "RTGS" | "UPI" | "Cheque" | "Cash";
  reconciled: boolean;
};

// --- deterministic pseudo-random so the build is stable -------------------
let seed = 42;
function rand() {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
}
function pick<T>(arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}
function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}
const TODAY = new Date();
function daysFromToday(n: number) {
  const d = new Date(TODAY);
  d.setDate(d.getDate() + n);
  return iso(d);
}

const CITIES = ["Ghaziabad", "Sahibabad", "Noida", "Greater Noida", "Delhi"];
const INDUSTRIES = [
  "Electrical Equipment",
  "Packaging",
  "Auto Components",
  "Industrial Machinery",
  "Building Materials",
  "B2B Wholesale",
];
const COMPANY_PREFIX = [
  "Shree",
  "Bharat",
  "National",
  "Shiv",
  "Gupta",
  "Aggarwal",
  "Northern",
  "Royal",
  "United",
  "Sona",
  "Krishna",
  "Om",
  "Vardhman",
  "Jindal",
  "Supreme",
  "Metro",
  "Delta",
  "Apex",
  "Prime",
  "Sunrise",
  "Capital",
  "Vikas",
  "Modern",
  "Standard",
];
const COMPANY_SUFFIX = [
  "Industries",
  "Enterprises",
  "Traders",
  "Engineering Works",
  "Electricals",
  "Pvt. Ltd.",
  "& Sons",
  "Corporation",
  "Distributors",
  "Fabricators",
  "Components",
  "Packaging Co.",
];
const FIRST_NAMES = [
  "Rajesh",
  "Sanjay",
  "Amit",
  "Vikram",
  "Deepak",
  "Suresh",
  "Anil",
  "Manoj",
  "Ravi",
  "Ashok",
  "Pankaj",
  "Naveen",
  "Rohit",
  "Vivek",
  "Sunita",
  "Pooja",
  "Neha",
  "Priya",
];
const LAST_NAMES = [
  "Gupta",
  "Sharma",
  "Agarwal",
  "Verma",
  "Jain",
  "Singh",
  "Mishra",
  "Khanna",
  "Tyagi",
  "Chaudhary",
];

function makeCustomers(n: number): Customer[] {
  const list: Customer[] = [];
  for (let i = 0; i < n; i++) {
    const company = `${pick(COMPANY_PREFIX)} ${pick(COMPANY_SUFFIX)}`;
    const contact = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
    const city = pick(CITIES);
    const id = `CUST-${String(1000 + i)}`;
    list.push({
      id,
      name: contact,
      company,
      contactPerson: contact,
      phone: `+91 ${90000 + Math.floor(rand() * 9999)}${10000 + Math.floor(rand() * 89999)}`,
      email: `${contact.split(" ")[0].toLowerCase()}@${company
        .toLowerCase()
        .replace(/[^a-z]+/g, "")
        .slice(0, 12)}.in`,
      city,
      industry: pick(INDUSTRIES),
      paymentTermsDays: pick([15, 30, 45, 60]),
      notes:
        rand() > 0.7
          ? "Prefers WhatsApp updates. Usually pays after month-end GST filing."
          : "",
    });
  }
  return list;
}

export const customers: Customer[] = makeCustomers(28);

const STATUS_WEIGHTS: { status: InvoiceStatus; weight: number }[] = [
  { status: "Paid", weight: 38 },
  { status: "Overdue", weight: 24 },
  { status: "Unpaid", weight: 16 },
  { status: "Partially Paid", weight: 14 },
  { status: "Disputed", weight: 6 },
  { status: "Cancelled", weight: 2 },
];
function weightedStatus(): InvoiceStatus {
  const total = STATUS_WEIGHTS.reduce((s, w) => s + w.weight, 0);
  let r = rand() * total;
  for (const w of STATUS_WEIGHTS) {
    if (r < w.weight) return w.status;
    r -= w.weight;
  }
  return "Unpaid";
}

function makeInvoices(cust: Customer[], perCustomerAvg = 4): Invoice[] {
  const list: Invoice[] = [];
  let counter = 7000;
  for (const c of cust) {
    const n = 1 + Math.floor(rand() * (perCustomerAvg * 2 - 1));
    for (let i = 0; i < n; i++) {
      const issuedDaysAgo = -Math.floor(rand() * 90);
      const invoiceDate = daysFromToday(issuedDaysAgo);
      const dueOffset = issuedDaysAgo + c.paymentTermsDays;
      const dueDate = daysFromToday(dueOffset);
      const amount = Math.round((8000 + rand() * 480000) / 100) * 100;
      let status = weightedStatus();
      // don't allow "Overdue" for invoices not yet due
      if (status === "Overdue" && dueOffset > 0) status = "Unpaid";
      let paidAmount = 0;
      if (status === "Paid") paidAmount = amount;
      if (status === "Partially Paid") paidAmount = Math.round((amount * (0.25 + rand() * 0.5)) / 100) * 100;
      list.push({
        id: `INV-${counter++}`,
        invoiceNumber: `DP/24-25/${counter}`,
        customerId: c.id,
        invoiceDate,
        dueDate,
        amount,
        paidAmount,
        status,
      });
    }
  }
  return list;
}

export const invoices: Invoice[] = makeInvoices(customers);

function outstandingOf(inv: Invoice) {
  return inv.status === "Cancelled" ? 0 : Math.max(inv.amount - inv.paidAmount, 0);
}
export { outstandingOf };

function makeFollowUps(inv: Invoice[]): FollowUp[] {
  const candidates = inv.filter((i) => i.status === "Overdue" || i.status === "Unpaid");
  const list: FollowUp[] = [];
  let n = 1;
  for (const i of candidates) {
    if (rand() > 0.55) continue;
    const overdueDays = Math.max(0, -daysUntil(i.dueDate));
    const priority: FollowUp["priority"] =
      overdueDays > 30 ? "High" : overdueDays > 7 ? "Medium" : "Low";
    const status = pick([
      "Scheduled",
      "Sent",
      "Responded",
      "No Response",
      "Promise to Pay",
    ] as FollowUp["status"][]);
    list.push({
      id: `FU-${1000 + n++}`,
      customerId: i.customerId,
      invoiceId: i.id,
      priority,
      channel: pick(["Email", "WhatsApp", "Phone Call"]),
      status,
      promiseToPayDate: status === "Promise to Pay" ? daysFromToday(Math.floor(rand() * 10) + 1) : null,
      nextAction:
        status === "Promise to Pay"
          ? "Confirm payment on promised date"
          : status === "No Response"
          ? "Escalate to phone call"
          : status === "Responded"
          ? "Awaiting payment confirmation"
          : "Send scheduled reminder",
      lastContact: daysFromToday(-Math.floor(rand() * 10)),
    });
  }
  return list;
}

function daysUntil(dateIso: string) {
  const d = new Date(dateIso);
  return Math.round((d.getTime() - TODAY.getTime()) / (1000 * 60 * 60 * 24));
}
export { daysUntil };

export const followUps: FollowUp[] = makeFollowUps(invoices);

const DISPUTE_CATEGORIES: Dispute["category"][] = [
  "Quantity Mismatch",
  "Quality Issue",
  "Rate Difference",
  "Duplicate Billing",
  "Damaged Goods",
  "Short Delivery",
];
const ASSIGNEES = ["Ritu Sharma", "Karan Mehta", "Ayesha Khan", "Devendra Rawat"];
function makeDisputes(inv: Invoice[]): Dispute[] {
  const disputed = inv.filter((i) => i.status === "Disputed");
  return disputed.map((i, idx) => {
    const status = pick(["Open", "Under Review", "Awaiting Customer", "Resolved", "Rejected"] as Dispute["status"][]);
    return {
      id: `DSP-${2000 + idx}`,
      invoiceId: i.id,
      customerId: i.customerId,
      category: pick(DISPUTE_CATEGORIES),
      description:
        "Customer has flagged a discrepancy on this invoice that requires verification against the delivery challan before payment is released.",
      assignedTo: pick(ASSIGNEES),
      status,
      raisedDate: daysFromToday(-Math.floor(rand() * 30)),
      nextActionDate: status === "Resolved" || status === "Rejected" ? null : daysFromToday(Math.floor(rand() * 7) + 1),
      resolutionNotes:
        status === "Resolved"
          ? "Credit note issued after joint verification with warehouse team."
          : status === "Rejected"
          ? "Claim could not be validated against delivery records; customer informed."
          : null,
    };
  });
}

export const disputes: Dispute[] = makeDisputes(invoices);

function makePayments(inv: Invoice[]): PaymentRecord[] {
  const paid = inv.filter((i) => i.status === "Paid" || i.status === "Partially Paid");
  return paid.map((i, idx) => ({
    id: `PAY-${5000 + idx}`,
    invoiceId: i.id,
    customerId: i.customerId,
    referenceNumber: `${pick(["NEFT", "UPI", "RTGS"])}${100000000 + Math.floor(rand() * 899999999)}`,
    amount: i.paidAmount,
    date: daysFromToday(-Math.floor(rand() * 20)),
    method: pick(["NEFT", "RTGS", "UPI", "Cheque", "Cash"]),
    reconciled: rand() > 0.15,
  }));
}

export const payments: PaymentRecord[] = makePayments(invoices);

// --------------------------- aggregate helpers -----------------------------

export function customerSummary(customerId: string) {
  const inv = invoices.filter((i) => i.customerId === customerId);
  const outstanding = inv.reduce((s, i) => s + outstandingOf(i), 0);
  const overdue = inv
    .filter((i) => i.status === "Overdue")
    .reduce((s, i) => s + outstandingOf(i), 0);
  return { invoiceCount: inv.length, outstanding, overdue };
}

export function totals() {
  const totalOutstanding = invoices.reduce((s, i) => s + outstandingOf(i), 0);
  const overdueAmount = invoices
    .filter((i) => i.status === "Overdue")
    .reduce((s, i) => s + outstandingOf(i), 0);
  const dueThisWeek = invoices
    .filter((i) => {
      const d = daysUntil(i.dueDate);
      return d >= 0 && d <= 7 && outstandingOf(i) > 0;
    })
    .reduce((s, i) => s + outstandingOf(i), 0);
  const paidThisMonth = payments
    .filter((p) => daysUntil(p.date) >= -30)
    .reduce((s, p) => s + p.amount, 0);
  return { totalOutstanding, overdueAmount, dueThisWeek, paidThisMonth };
}

export function ageingBuckets() {
  const buckets = [
    { label: "Not Due", min: -Infinity, max: -1, amount: 0 },
    { label: "0-15 days", min: 0, max: 15, amount: 0 },
    { label: "16-30 days", min: 16, max: 30, amount: 0 },
    { label: "31-60 days", min: 31, max: 60, amount: 0 },
    { label: "60+ days", min: 61, max: Infinity, amount: 0 },
  ];
  for (const i of invoices) {
    const outstanding = outstandingOf(i);
    if (outstanding <= 0) continue;
    const overdueDays = Math.max(0, -daysUntil(i.dueDate));
    const notYetDue = daysUntil(i.dueDate) >= 0;
    const bucket = notYetDue
      ? buckets[0]
      : buckets.find((b) => overdueDays >= b.min && overdueDays <= b.max) ?? buckets[buckets.length - 1];
    bucket.amount += outstanding;
  }
  return buckets;
}

export function topOverdueCustomers(limit = 6) {
  const map = new Map<string, number>();
  for (const i of invoices) {
    if (i.status !== "Overdue") continue;
    map.set(i.customerId, (map.get(i.customerId) ?? 0) + outstandingOf(i));
  }
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([customerId, amount]) => ({
      customer: customers.find((c) => c.id === customerId)!,
      amount,
    }));
}

export function monthlyCollectionTrend() {
  // last 6 months, synthetic but stable trend
  const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const base = 1800000;
  return months.map((m, idx) => ({
    month: m,
    collected: Math.round(base * (0.8 + idx * 0.07 + (idx % 2 === 0 ? 0.03 : -0.02))),
    invoiced: Math.round(base * (1.05 + idx * 0.05)),
  }));
}

export function recentActivity() {
  type Activity = { id: string; text: string; time: string; type: "payment" | "followup" | "dispute" | "invoice" };
  const acts: Activity[] = [];
  payments.slice(0, 5).forEach((p, idx) => {
    const c = customers.find((c) => c.id === p.customerId)!;
    acts.push({
      id: `act-pay-${idx}`,
      text: `Payment of ${p.amount.toLocaleString("en-IN")} recorded from ${c.company} (${p.method})`,
      time: p.date,
      type: "payment",
    });
  });
  followUps.slice(0, 5).forEach((f, idx) => {
    const c = customers.find((c) => c.id === f.customerId)!;
    acts.push({
      id: `act-fu-${idx}`,
      text: `${f.channel} reminder ${f.status.toLowerCase()} — ${c.company}`,
      time: f.lastContact,
      type: "followup",
    });
  });
  return acts.sort((a, b) => (a.time < b.time ? 1 : -1)).slice(0, 8);
}
