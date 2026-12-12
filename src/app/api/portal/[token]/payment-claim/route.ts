import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customerNotes, invoices } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { resolvePortalToken } from "@/lib/portal";
import { notifyOrgManagers } from "@/lib/notifications";

// Public: a customer saying "I've paid this" from their portal. We never
// record a payment on their word — that's the team's job to reconcile —
// so this writes a customer note and notifies the org's managers.
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const cust = await resolvePortalToken(token);
  if (!cust) return NextResponse.json({ error: "This link is invalid or has expired." }, { status: 404 });

  let body: { invoiceId?: string; amount?: number; paidOn?: string; reference?: string; note?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e9) {
    return NextResponse.json({ error: "Please enter the amount you paid." }, { status: 400 });
  }
  const paidOn = body.paidOn ? new Date(body.paidOn) : new Date();
  if (isNaN(paidOn.getTime())) return NextResponse.json({ error: "Invalid payment date." }, { status: 400 });
  const reference = String(body.reference ?? "").trim().slice(0, 120);
  const note = String(body.note ?? "").trim().slice(0, 500);

  let invoiceLabel = "";
  if (body.invoiceId) {
    const [inv] = await db
      .select({ id: invoices.id, invoiceNumber: invoices.invoiceNumber })
      .from(invoices)
      .where(and(eq(invoices.id, String(body.invoiceId)), eq(invoices.customerId, cust.id)))
      .limit(1);
    if (!inv) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    invoiceLabel = ` against invoice ${inv.invoiceNumber}`;
  }

  const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);
  const when = paidOn.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const content =
    `Customer reported via portal: paid ${inr}${invoiceLabel} on ${when}` +
    (reference ? ` (ref: ${reference})` : "") +
    (note ? `. Note: "${note}"` : "") +
    ". Please verify against the bank statement and record the payment.";

  await db.insert(customerNotes).values({
    organizationId: cust.organizationId,
    customerId: cust.id,
    authorId: null,
    type: "NOTE",
    content,
  });

  await notifyOrgManagers({
    organizationId: cust.organizationId,
    type: "PAYMENT",
    title: `${cust.businessName} says they paid ${inr}`,
    body: `Reported via their portal${invoiceLabel}${reference ? ` · ref ${reference}` : ""}. Verify and record it.`,
    link: `/dashboard/customers/${cust.id}`,
    entityType: "Customer",
    entityId: cust.id,
  });

  return NextResponse.json({ ok: true });
}
