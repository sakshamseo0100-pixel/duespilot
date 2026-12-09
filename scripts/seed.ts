// Seeds the database with ONE demo organization, a user per role, and a
// realistic (but synthetic) set of customers / invoices / payments /
// follow-ups / disputes — generated the same way the old static mock data
// was, but now written as real rows with real payment-allocation records
// driving the outstanding-balance calculation.
//
// Run with: npm run db:seed
// Safe to re-run against an empty DB; it checks for an existing org first.

import "dotenv/config";
import { db } from "../src/db";
import {
  organizations,
  users,
  customers,
  invoices,
  payments,
  paymentAllocations,
  followUps,
  disputes,
} from "../src/db/schema";
import { hashPassword } from "../src/lib/auth";
import { eq } from "drizzle-orm";

let seed = 42;
function rand() {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
}
function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}
const TODAY = new Date();
function daysFromToday(n: number): Date {
  const d = new Date(TODAY);
  d.setDate(d.getDate() + n);
  return d;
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
  "Shree", "Bharat", "National", "Shiv", "Gupta", "Aggarwal", "Northern",
  "Royal", "United", "Sona", "Krishna", "Om", "Vardhman", "Jindal",
  "Supreme", "Metro", "Delta", "Apex", "Prime", "Sunrise", "Capital",
  "Vikas", "Modern", "Standard",
];
const COMPANY_SUFFIX = [
  "Industries", "Enterprises", "Traders", "Engineering Works", "Electricals",
  "Pvt. Ltd.", "& Sons", "Corporation", "Distributors", "Fabricators",
  "Components", "Packaging Co.",
];
const FIRST_NAMES = [
  "Rajesh", "Sanjay", "Amit", "Vikram", "Deepak", "Suresh", "Anil", "Manoj",
  "Ravi", "Ashok", "Pankaj", "Naveen", "Rohit", "Vivek", "Sunita", "Pooja",
  "Neha", "Priya",
];
const LAST_NAMES = [
  "Gupta", "Sharma", "Agarwal", "Verma", "Jain", "Singh", "Mishra", "Khanna",
  "Tyagi", "Chaudhary",
];

async function main() {
  const existing = await db
    .select({ id: organizations.id })
    .from(organizations)
    .limit(1);

  if (existing.length > 0) {
    console.log(
      "A seeded organization already exists — skipping seed. Delete the DB rows first if you want to reseed."
    );
    return;
  }

  console.log("Creating demo organization...");
  const [org] = await db
    .insert(organizations)
    .values({ name: "Shree Bharat Industries (Demo)" })
    .returning();

  console.log("Creating users (one per role)...");
  const demoUsers = [
    { name: "Saksham Owner", email: "owner@duespilot.demo", role: "OWNER" as const },
    { name: "Admin User", email: "admin@duespilot.demo", role: "ADMIN" as const },
    { name: "Ritu Sharma", email: "finance@duespilot.demo", role: "FINANCE_MANAGER" as const },
    { name: "Karan Mehta", email: "accounts@duespilot.demo", role: "ACCOUNTS_EXECUTIVE" as const },
    { name: "Ayesha Khan", email: "viewer@duespilot.demo", role: "READ_ONLY" as const },
  ];
  const DEMO_PASSWORD = "DuesPilot@123";
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const insertedUsers = await db
    .insert(users)
    .values(
      demoUsers.map((u) => ({
        organizationId: org.id,
        name: u.name,
        email: u.email,
        passwordHash,
        role: u.role,
      }))
    )
    .returning();

  const assignees = insertedUsers.filter((u) =>
    ["FINANCE_MANAGER", "ACCOUNTS_EXECUTIVE"].includes(u.role)
  );

  console.log("Creating customers...");
  const customerRows = Array.from({ length: 28 }).map((_, i) => {
    const company = `${pick(COMPANY_PREFIX)} ${pick(COMPANY_SUFFIX)}`;
    const contact = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
    return {
      organizationId: org.id,
      code: `CUST-${String(1000 + i)}`,
      businessName: company,
      contactPerson: contact,
      phone: `+91 ${90000 + Math.floor(rand() * 9999)}${10000 + Math.floor(rand() * 89999)}`,
      email: `${contact.split(" ")[0].toLowerCase()}@${company
        .toLowerCase()
        .replace(/[^a-z]+/g, "")
        .slice(0, 12)}.in`,
      city: pick(CITIES),
      industry: pick(INDUSTRIES),
      paymentTermsDays: pick([15, 30, 45, 60]),
      notes:
        rand() > 0.7
          ? "Prefers WhatsApp updates. Usually pays after month-end GST filing."
          : null,
    };
  });
  const insertedCustomers = await db
    .insert(customers)
    .values(customerRows)
    .returning();

  console.log("Creating invoices, payments and allocations...");
  const STATUS_WEIGHTS: { status: "PAID" | "OVERDUE" | "UNPAID" | "PARTIALLY_PAID" | "DISPUTED"; weight: number }[] = [
    { status: "PAID", weight: 38 },
    { status: "OVERDUE", weight: 24 },
    { status: "UNPAID", weight: 16 },
    { status: "PARTIALLY_PAID", weight: 14 },
    { status: "DISPUTED", weight: 6 },
  ];
  function weightedStatus() {
    const total = STATUS_WEIGHTS.reduce((s, w) => s + w.weight, 0);
    let r = rand() * total;
    for (const w of STATUS_WEIGHTS) {
      if (r < w.weight) return w.status;
      r -= w.weight;
    }
    return "UNPAID" as const;
  }

  let invoiceCounter = 7000;
  const allDisputeCandidates: { invoiceId: string; customerId: string }[] = [];
  const allFollowUpCandidates: { invoiceId: string; customerId: string; dueDate: Date }[] = [];

  for (const cust of insertedCustomers) {
    const n = 1 + Math.floor(rand() * 7);
    for (let i = 0; i < n; i++) {
      const issuedDaysAgo = -Math.floor(rand() * 90);
      const invoiceDate = daysFromToday(issuedDaysAgo);
      const dueOffset = issuedDaysAgo + cust.paymentTermsDays;
      const dueDate = daysFromToday(dueOffset);
      const amount = Math.round((8000 + rand() * 480000) / 100) * 100;

      let status = weightedStatus();
      if (status === "OVERDUE" && dueOffset > 0) status = "UNPAID";

      invoiceCounter++;
      const [invoice] = await db
        .insert(invoices)
        .values({
          organizationId: org.id,
          customerId: cust.id,
          invoiceNumber: `DP/24-25/${invoiceCounter}`,
          invoiceDate,
          dueDate,
          amount,
          status,
        })
        .returning();

      // Record a REAL payment + allocation for paid / partially-paid
      // invoices, rather than a bare "paidAmount" column — this is what
      // makes the outstanding-balance math derive from actual records.
      if (status === "PAID" || status === "PARTIALLY_PAID") {
        const paidAmount =
          status === "PAID"
            ? amount
            : Math.round((amount * (0.25 + rand() * 0.5)) / 100) * 100;

        const [payment] = await db
          .insert(payments)
          .values({
            organizationId: org.id,
            customerId: cust.id,
            amount: paidAmount,
            paymentDate: daysFromToday(-Math.floor(rand() * 20)),
            method: pick(["NEFT", "RTGS", "UPI", "CHEQUE"] as const),
            referenceNumber: `${pick(["NEFT", "UPI", "RTGS"])}${100000000 + Math.floor(rand() * 899999999)}`,
          })
          .returning();

        await db.insert(paymentAllocations).values({
          paymentId: payment.id,
          invoiceId: invoice.id,
          amount: paidAmount,
        });
      }

      if (status === "DISPUTED") {
        allDisputeCandidates.push({ invoiceId: invoice.id, customerId: cust.id });
      }
      if (status === "OVERDUE" || status === "UNPAID") {
        allFollowUpCandidates.push({
          invoiceId: invoice.id,
          customerId: cust.id,
          dueDate,
        });
      }
    }
  }

  console.log("Creating follow-ups...");
  const DISPUTE_CATEGORIES = ["QUANTITY", "QUALITY", "RATE", "BILLING", "DAMAGE", "DELIVERY"] as const;

  for (const cand of allFollowUpCandidates) {
    if (rand() > 0.55) continue;
    const overdueDays = Math.max(
      0,
      Math.round((TODAY.getTime() - cand.dueDate.getTime()) / 86400000)
    );
    const priority = overdueDays > 30 ? "High" : overdueDays > 7 ? "Medium" : "Low";
    const status = pick([
      "SCHEDULED", "CONTACTED", "PROMISE_TO_PAY", "PENDING", "AWAITING_PAYMENT",
    ] as const);
    await db.insert(followUps).values({
      organizationId: org.id,
      customerId: cand.customerId,
      invoiceId: cand.invoiceId,
      status,
      channel: pick(["EMAIL", "WHATSAPP", "PHONE_CALL"] as const),
      priority,
      promiseToPayDate:
        status === "PROMISE_TO_PAY" ? daysFromToday(Math.floor(rand() * 10) + 1) : null,
      nextAction:
        status === "PROMISE_TO_PAY"
          ? "Confirm payment on promised date"
          : status === "AWAITING_PAYMENT"
          ? "Awaiting payment confirmation"
          : "Send scheduled reminder",
      assignedToId: assignees.length ? pick(assignees).id : null,
      lastContactAt: daysFromToday(-Math.floor(rand() * 10)),
    });
  }

  console.log("Creating disputes...");
  for (const cand of allDisputeCandidates) {
    const status = pick(["OPEN", "UNDER_REVIEW", "AWAITING_CUSTOMER", "RESOLVED", "REJECTED"] as const);
    await db.insert(disputes).values({
      organizationId: org.id,
      customerId: cand.customerId,
      invoiceId: cand.invoiceId,
      category: pick(DISPUTE_CATEGORIES),
      description:
        "Customer has flagged a discrepancy on this invoice that requires verification against the delivery challan before payment is released.",
      status,
      assignedToId: assignees.length ? pick(assignees).id : null,
      nextActionDate:
        status === "RESOLVED" || status === "REJECTED"
          ? null
          : daysFromToday(Math.floor(rand() * 7) + 1),
      resolutionNotes:
        status === "RESOLVED"
          ? "Credit note issued after joint verification with warehouse team."
          : status === "REJECTED"
          ? "Claim could not be validated against delivery records; customer informed."
          : null,
    });
  }

  console.log("\nSeed complete.");
  console.log(`Organization: ${org.name} (${org.id})`);
  console.log("\nDemo login credentials (all roles share the same password):");
  for (const u of demoUsers) {
    console.log(`  ${u.role.padEnd(20)} ${u.email}`);
  }
  console.log(`  password: ${DEMO_PASSWORD}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
