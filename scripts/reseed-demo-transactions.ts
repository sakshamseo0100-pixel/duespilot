// Regenerates invoices / payments / follow-ups / disputes for the existing
// demo organization (found via the owner@duespilot.demo user) so the data
// spans a realistic multi-year history (Jan 2024 .. Nov 2026) instead of
// just the last ~90 days. Customers and users are left untouched — only
// the transactional tables are wiped and rebuilt for that one org.
//
// Run with: npx tsx scripts/reseed-demo-transactions.ts
// Point it at a different database by setting APP_DATABASE_URL (or
// DATABASE_URL) before running — it uses the same src/db client as the app.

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
import { eq } from "drizzle-orm";

let seed = 1337;
function rand() {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
}
function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

const TODAY = new Date();
const RANGE_START = new Date(2024, 0, 1); // Jan 1, 2024
const RANGE_END = new Date(2026, 10, 30); // Nov 30, 2026
const RECENT_WINDOW_DAYS = 120; // invoices newer than this use the "active collections" status mix

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}
function randomDateInRange(start: Date, end: Date): Date {
  return new Date(start.getTime() + rand() * (end.getTime() - start.getTime()));
}
function fiscalYearLabel(d: Date): string {
  const y = d.getFullYear();
  const startYear = d.getMonth() >= 3 ? y : y - 1; // Indian FY starts in April
  const a = String(startYear % 100).padStart(2, "0");
  const b = String((startYear + 1) % 100).padStart(2, "0");
  return `${a}-${b}`;
}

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
function historicalStatus() {
  // Older invoices should mostly be long since settled, with a small tail
  // of chronic/legacy issues so Disputes/Collections aren't ONLY populated
  // with recent data.
  const r = rand();
  if (r < 0.9) return "PAID" as const;
  if (r < 0.95) return "DISPUTED" as const;
  if (r < 0.98) return "OVERDUE" as const;
  return "PARTIALLY_PAID" as const;
}

async function main() {
  const ownerRow = await db
    .select({ organizationId: users.organizationId })
    .from(users)
    .where(eq(users.email, "owner@duespilot.demo"))
    .limit(1);
  if (!ownerRow.length) {
    throw new Error("No user with email owner@duespilot.demo found — is the demo org seeded in this database?");
  }
  const orgId = ownerRow[0].organizationId;

  const [org] = await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1);
  console.log(`Target organization: ${org?.name} (${orgId})`);

  const existingCustomers = await db.select().from(customers).where(eq(customers.organizationId, orgId));
  if (existingCustomers.length === 0) {
    throw new Error("This org has no customers — nothing to attach invoices to.");
  }
  console.log(`Found ${existingCustomers.length} existing customers (kept as-is).`);

  const orgUsers = await db.select().from(users).where(eq(users.organizationId, orgId));
  const assignees = orgUsers.filter((u) => ["FINANCE_MANAGER", "ACCOUNTS_EXECUTIVE"].includes(u.role));

  console.log("Wiping existing follow-ups, disputes, payments (cascades allocations) and invoices for this org...");
  await db.delete(followUps).where(eq(followUps.organizationId, orgId));
  await db.delete(disputes).where(eq(disputes.organizationId, orgId));
  await db.delete(payments).where(eq(payments.organizationId, orgId));
  await db.delete(invoices).where(eq(invoices.organizationId, orgId));

  console.log(`Generating invoices spanning ${RANGE_START.toDateString()} .. ${RANGE_END.toDateString()}...`);

  let invoiceCounter = 7000;
  let paymentCount = 0;
  const allDisputeCandidates: { invoiceId: string; customerId: string }[] = [];
  const allFollowUpCandidates: { invoiceId: string; customerId: string; dueDate: Date }[] = [];

  for (const cust of existingCustomers) {
    const n = 15 + Math.floor(rand() * 30); // 15..44 invoices per customer across ~3 years
    for (let i = 0; i < n; i++) {
      const invoiceDate = randomDateInRange(RANGE_START, RANGE_END);
      const dueDate = addDays(invoiceDate, cust.paymentTermsDays);
      const amount = Math.round((8000 + rand() * 480000) / 100) * 100;
      const ageDays = (TODAY.getTime() - invoiceDate.getTime()) / 86400000;

      let status = ageDays > RECENT_WINDOW_DAYS ? historicalStatus() : weightedStatus();
      if (status === "OVERDUE" && dueDate.getTime() > TODAY.getTime()) status = "UNPAID";

      invoiceCounter++;
      const fy = fiscalYearLabel(invoiceDate);
      const [invoice] = await db
        .insert(invoices)
        .values({
          organizationId: orgId,
          customerId: cust.id,
          invoiceNumber: `DP/${fy}/${invoiceCounter}`,
          invoiceDate,
          dueDate,
          amount,
          status,
        })
        .returning();

      if (status === "PAID" || status === "PARTIALLY_PAID") {
        const paidAmount = status === "PAID" ? amount : Math.round((amount * (0.25 + rand() * 0.5)) / 100) * 100;

        let paymentDate = addDays(dueDate, Math.floor(rand() * 20) - 5);
        if (paymentDate.getTime() < invoiceDate.getTime()) paymentDate = addDays(invoiceDate, 1);
        if (paymentDate.getTime() > TODAY.getTime()) paymentDate = TODAY;

        const [payment] = await db
          .insert(payments)
          .values({
            organizationId: orgId,
            customerId: cust.id,
            amount: paidAmount,
            paymentDate,
            method: pick(["NEFT", "RTGS", "UPI", "CHEQUE"] as const),
            referenceNumber: `${pick(["NEFT", "UPI", "RTGS"])}${100000000 + Math.floor(rand() * 899999999)}`,
          })
          .returning();

        await db.insert(paymentAllocations).values({ paymentId: payment.id, invoiceId: invoice.id, amount: paidAmount });
        paymentCount++;
      }

      if (status === "DISPUTED") {
        allDisputeCandidates.push({ invoiceId: invoice.id, customerId: cust.id });
      }
      if (status === "OVERDUE" || status === "UNPAID") {
        allFollowUpCandidates.push({ invoiceId: invoice.id, customerId: cust.id, dueDate });
      }
    }
  }

  console.log(`Inserted ${invoiceCounter - 7000} invoices, ${paymentCount} payments.`);
  console.log("Creating follow-ups...");

  let followUpCount = 0;
  for (const cand of allFollowUpCandidates) {
    if (rand() > 0.55) continue;
    const overdueDays = Math.max(0, Math.round((TODAY.getTime() - cand.dueDate.getTime()) / 86400000));
    const priority = overdueDays > 30 ? "High" : overdueDays > 7 ? "Medium" : "Low";
    const status = pick(["SCHEDULED", "CONTACTED", "PROMISE_TO_PAY", "PENDING", "AWAITING_PAYMENT"] as const);
    await db.insert(followUps).values({
      organizationId: orgId,
      customerId: cand.customerId,
      invoiceId: cand.invoiceId,
      status,
      channel: pick(["EMAIL", "WHATSAPP", "PHONE_CALL"] as const),
      priority,
      promiseToPayDate: status === "PROMISE_TO_PAY" ? addDays(TODAY, Math.floor(rand() * 10) + 1) : null,
      nextAction:
        status === "PROMISE_TO_PAY"
          ? "Confirm payment on promised date"
          : status === "AWAITING_PAYMENT"
          ? "Awaiting payment confirmation"
          : "Send scheduled reminder",
      assignedToId: assignees.length ? pick(assignees).id : null,
      lastContactAt: addDays(TODAY, -Math.floor(rand() * 10)),
    });
    followUpCount++;
  }

  console.log("Creating disputes...");
  const DISPUTE_CATEGORIES = ["QUANTITY", "QUALITY", "RATE", "BILLING", "DAMAGE", "DELIVERY"] as const;
  for (const cand of allDisputeCandidates) {
    const status = pick(["OPEN", "UNDER_REVIEW", "AWAITING_CUSTOMER", "RESOLVED", "REJECTED"] as const);
    await db.insert(disputes).values({
      organizationId: orgId,
      customerId: cand.customerId,
      invoiceId: cand.invoiceId,
      category: pick(DISPUTE_CATEGORIES),
      description:
        "Customer has flagged a discrepancy on this invoice that requires verification against the delivery challan before payment is released.",
      status,
      assignedToId: assignees.length ? pick(assignees).id : null,
      nextActionDate: status === "RESOLVED" || status === "REJECTED" ? null : addDays(TODAY, Math.floor(rand() * 7) + 1),
      resolutionNotes:
        status === "RESOLVED"
          ? "Credit note issued after joint verification with warehouse team."
          : status === "REJECTED"
          ? "Claim could not be validated against delivery records; customer informed."
          : null,
    });
  }

  console.log(`\nDone. ${invoiceCounter - 7000} invoices, ${paymentCount} payments, ${followUpCount} follow-ups, ${allDisputeCandidates.length} disputes.`);
  console.log(`Data now spans ${RANGE_START.toDateString()} .. ${RANGE_END.toDateString()} for org ${org?.name}.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
