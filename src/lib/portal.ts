// Customer self-service portal.
//
// Every customer can be given an unguessable link (/p/<token>) that opens
// their own statement — outstanding invoices, what's overdue, payments
// received — with no login. From there they can tell the business "I've
// paid this", which lands as a notification + customer note for the team to
// reconcile. Tokens are generated lazily (first time a link is needed) and
// are the only thing the public routes trust: everything is scoped to the
// customer row the token resolves to.

import { randomBytes } from "crypto";
import { db } from "@/db";
import { customers, organizations, invoices, payments } from "@/db/schema";
import { and, desc, eq, sql } from "drizzle-orm";
import { SITE_URL } from "@/lib/site";

export function portalUrl(token: string): string {
  return `${SITE_URL}/p/${token}`;
}

/** Returns the customer's portal token, minting one if they don't have it yet. */
export async function ensurePortalToken(customerId: string): Promise<string> {
  const [row] = await db.select({ token: customers.portalToken }).from(customers).where(eq(customers.id, customerId)).limit(1);
  if (!row) throw new Error("Customer not found");
  if (row.token) return row.token;
  // 24 bytes → 32 url-safe chars; collision chance is negligible, and the
  // unique index would reject one anyway.
  const token = randomBytes(24).toString("base64url");
  await db.update(customers).set({ portalToken: token, updatedAt: new Date() }).where(eq(customers.id, customerId));
  return token;
}

export type PortalInvoice = {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  amount: number;
  paid: number;
  outstanding: number;
  status: "UNPAID" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "DISPUTED" | "CANCELLED";
  daysOverdue: number;
};

export type PortalStatement = {
  organization: { name: string };
  customer: { id: string; businessName: string; code: string; contactPerson: string };
  totals: { outstanding: number; overdue: number; openInvoices: number };
  invoices: PortalInvoice[];
  recentPayments: { id: string; paymentDate: string; amount: number; method: string; referenceNumber: string | null }[];
  generatedAt: string;
};

export async function loadPortalStatement(token: string): Promise<PortalStatement | null> {
  if (!token || token.length < 16) return null;
  const [cust] = await db
    .select({
      id: customers.id,
      organizationId: customers.organizationId,
      businessName: customers.businessName,
      code: customers.code,
      contactPerson: customers.contactPerson,
      orgName: organizations.name,
      orgStatus: organizations.status,
    })
    .from(customers)
    .innerJoin(organizations, eq(organizations.id, customers.organizationId))
    .where(eq(customers.portalToken, token))
    .limit(1);
  if (!cust || cust.orgStatus !== "ACTIVE") return null;

  const rows = await db
    .select({
      id: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      invoiceDate: invoices.invoiceDate,
      dueDate: invoices.dueDate,
      amount: invoices.amount,
      status: invoices.status,
      paid: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = ${invoices.id}), 0)`,
    })
    .from(invoices)
    .where(and(eq(invoices.customerId, cust.id), sql`${invoices.status} <> 'CANCELLED'`))
    .orderBy(desc(invoices.invoiceDate));

  const now = Date.now();
  const list: PortalInvoice[] = rows.map((r) => {
    const paid = Number(r.paid);
    const outstanding = Math.max(0, r.amount - paid);
    const daysOverdue = outstanding > 0.01 ? Math.max(0, Math.floor((now - r.dueDate.getTime()) / 86400000)) : 0;
    return {
      id: r.id,
      invoiceNumber: r.invoiceNumber,
      invoiceDate: r.invoiceDate.toISOString(),
      dueDate: r.dueDate.toISOString(),
      amount: r.amount,
      paid,
      outstanding,
      status: r.status,
      daysOverdue,
    };
  });

  const open = list.filter((i) => i.outstanding > 0.01);
  const totals = {
    outstanding: open.reduce((s, i) => s + i.outstanding, 0),
    overdue: open.filter((i) => i.daysOverdue > 0).reduce((s, i) => s + i.outstanding, 0),
    openInvoices: open.length,
  };

  const recentPayments = await db
    .select({
      id: payments.id,
      paymentDate: payments.paymentDate,
      amount: payments.amount,
      method: payments.method,
      referenceNumber: payments.referenceNumber,
    })
    .from(payments)
    .where(eq(payments.customerId, cust.id))
    .orderBy(desc(payments.paymentDate))
    .limit(10);


  return {
    organization: { name: cust.orgName },
    customer: { id: cust.id, businessName: cust.businessName, code: cust.code, contactPerson: cust.contactPerson },
    totals,
    invoices: list,
    recentPayments: recentPayments.map((p) => ({
      id: p.id,
      paymentDate: p.paymentDate.toISOString(),
      amount: p.amount,
      method: p.method,
      referenceNumber: p.referenceNumber,
    })),
    generatedAt: new Date().toISOString(),
  };
}

/** The org + customer a token belongs to, for the payment-claim route. */
export async function resolvePortalToken(token: string) {
  if (!token || token.length < 16) return null;
  const [cust] = await db
    .select({ id: customers.id, organizationId: customers.organizationId, businessName: customers.businessName })
    .from(customers)
    .where(eq(customers.portalToken, token))
    .limit(1);
  return cust ?? null;
}
