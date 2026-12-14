import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customers, invoices, payments } from "@/db/schema";
import { and, eq, gte, lte, isNull } from "drizzle-orm";
import { authenticateApiRequest, apiError } from "@/lib/api-auth";
import { requireFeature } from "@/lib/subscription";
import { buildTallyExportXml, type ExportCustomer, type ExportInvoice, type ExportPayment } from "@/lib/tally-busy-export";

// Powers the optional local sync bridge (public/tally-sync/) that a
// customer can run on the same computer as their TallyPrime — see that
// script's comments for the full flow. Same Growth-plan feature and the
// same XML as the dashboard's manual download
// (src/app/api/integrations/tally-busy/route.ts), just reachable with an
// API key instead of a browser session, and with a `since` convenience
// param for incremental syncing.
export async function GET(req: NextRequest) {
  try {
    const caller = await authenticateApiRequest(req, "READ");
    await requireFeature(caller.organizationId, "ERP_EXPORT");

    const { searchParams } = req.nextUrl;
    const since = searchParams.get("since");
    const fromRaw = since ?? searchParams.get("from");
    const toRaw = searchParams.get("to");
    const from = fromRaw ? new Date(fromRaw) : null;
    const to = toRaw ? new Date(toRaw) : null;
    if (fromRaw && (!from || Number.isNaN(from.getTime()))) {
      return NextResponse.json({ error: { message: "Invalid 'since'/'from' date." } }, { status: 400 });
    }
    if (toRaw && (!to || Number.isNaN(to.getTime()))) {
      return NextResponse.json({ error: { message: "Invalid 'to' date." } }, { status: 400 });
    }
    if (to) to.setUTCHours(23, 59, 59, 999);

    const custRows = await db
      .select({
        id: customers.id,
        businessName: customers.businessName,
        contactPerson: customers.contactPerson,
        phone: customers.phone,
        email: customers.email,
        gstin: customers.gstin,
        billingAddress: customers.billingAddress,
        city: customers.city,
      })
      .from(customers)
      .where(eq(customers.organizationId, caller.organizationId));
    const exportCustomers: ExportCustomer[] = custRows;

    const invWhere = [eq(invoices.organizationId, caller.organizationId), isNull(invoices.cancelledAt)];
    if (from) invWhere.push(gte(invoices.invoiceDate, from));
    if (to) invWhere.push(lte(invoices.invoiceDate, to));
    const invRows = await db
      .select({
        id: invoices.id,
        customerId: invoices.customerId,
        invoiceNumber: invoices.invoiceNumber,
        invoiceDate: invoices.invoiceDate,
        amount: invoices.amount,
        status: invoices.status,
      })
      .from(invoices)
      .where(and(...invWhere));
    const exportInvoices: ExportInvoice[] = invRows;

    const payWhere = [eq(payments.organizationId, caller.organizationId)];
    if (from) payWhere.push(gte(payments.paymentDate, from));
    if (to) payWhere.push(lte(payments.paymentDate, to));
    const payRows = await db
      .select({
        id: payments.id,
        customerId: payments.customerId,
        amount: payments.amount,
        paymentDate: payments.paymentDate,
        method: payments.method,
        referenceNumber: payments.referenceNumber,
      })
      .from(payments)
      .where(and(...payWhere));
    const exportPayments: ExportPayment[] = payRows;

    const xml = buildTallyExportXml({ customers: exportCustomers, invoices: exportInvoices, payments: exportPayments });
    return new NextResponse(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
  } catch (err) {
    return apiError(err);
  }
}
