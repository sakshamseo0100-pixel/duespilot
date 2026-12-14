import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customers, invoices, payments } from "@/db/schema";
import { and, eq, gte, lte, isNull } from "drizzle-orm";
import * as XLSX from "xlsx";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { requireFeature } from "@/lib/subscription";
import {
  buildTallyExportXml,
  buildBusyExportRows,
  type ExportCustomer,
  type ExportInvoice,
  type ExportPayment,
} from "@/lib/tally-busy-export";

// Growth-plan "Tally / Busy export" — Tally and Busy are both desktop
// accounting software with no cloud API or OAuth app-registration a third
// party can call, so this is a one-way, credential-free file export: the
// owner downloads a Tally XML or Busy Excel file here and imports it from
// inside their own Tally/Busy (see src/lib/tally-busy-export.ts for the
// format references). ?format=tally|busy, optional ?from=&to= (ISO dates,
// inclusive) to scope which invoices/payments are included — customers are
// always exported in full so ledgers/parties resolve correctly on the
// Tally/Busy side even for an invoice outside the date range.
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);
    await requireFeature(user.organizationId, "ERP_EXPORT");

    const { searchParams } = new URL(req.url);
    const format = searchParams.get("format");
    if (format !== "tally" && format !== "busy") {
      throw new ValidationError("format must be 'tally' or 'busy'.");
    }

    const fromRaw = searchParams.get("from");
    const toRaw = searchParams.get("to");
    const from = fromRaw ? new Date(fromRaw) : null;
    const to = toRaw ? new Date(toRaw) : null;
    if (from && Number.isNaN(from.getTime())) throw new ValidationError("Invalid 'from' date.");
    if (to && Number.isNaN(to.getTime())) throw new ValidationError("Invalid 'to' date.");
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
      .where(eq(customers.organizationId, user.organizationId));
    const exportCustomers: ExportCustomer[] = custRows;

    const invWhere = [eq(invoices.organizationId, user.organizationId), isNull(invoices.cancelledAt)];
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

    const payWhere = [eq(payments.organizationId, user.organizationId)];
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

    if (format === "tally") {
      const xml = buildTallyExportXml({ customers: exportCustomers, invoices: exportInvoices, payments: exportPayments });
      return new NextResponse(xml, {
        headers: {
          "Content-Type": "application/xml; charset=utf-8",
          "Content-Disposition": 'attachment; filename="duespilot-tally-export.xml"',
        },
      });
    }

    const { partyMaster, saleVouchers, receiptVouchers } = buildBusyExportRows({
      customers: exportCustomers,
      invoices: exportInvoices,
      payments: exportPayments,
    });
    const wb = XLSX.utils.book_new();
    const partyWs = XLSX.utils.json_to_sheet(partyMaster);
    const saleWs = XLSX.utils.json_to_sheet(saleVouchers);
    const receiptWs = XLSX.utils.json_to_sheet(receiptVouchers);
    XLSX.utils.book_append_sheet(wb, partyWs, "Party Master");
    XLSX.utils.book_append_sheet(wb, saleWs, "Sale Vouchers");
    XLSX.utils.book_append_sheet(wb, receiptWs, "Receipt Vouchers");
    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="duespilot-busy-export.xlsx"',
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
