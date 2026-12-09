import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { invoices, customers } from "@/db/schema";
import { and, eq, ilike, sql } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, audit } from "@/lib/api-helpers";

type ImportRow = {
  rowNumber: number;
  invoiceNumber?: string;
  customerName?: string;
  customerPhone?: string;
  invoiceDate?: string;
  dueDate?: string;
  amount?: string | number;
  notes?: string;
};

type RowResult = {
  rowNumber: number;
  status: "imported" | "skipped";
  error?: string;
  invoiceNumber?: string;
};

// Step 6-9 of the CSV/Excel import spec: duplicate detection, validation
// with per-row errors (never silently discarding rows), customer
// auto-resolution, and a final import summary.
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);

    const body = await req.json();
    const rows: ImportRow[] = Array.isArray(body.rows) ? body.rows : [];
    if (rows.length === 0) {
      return NextResponse.json({ error: "No rows to import." }, { status: 400 });
    }
    if (rows.length > 5000) {
      return NextResponse.json(
        { error: "Import is limited to 5,000 rows per file. Please split your file." },
        { status: 400 }
      );
    }

    const results: RowResult[] = [];
    // Track invoice numbers seen within this batch per customer, so two
    // rows in the same file referencing the same customer+number both get
    // flagged (duplicate WITHIN the file, not just against the DB).
    const seenInBatch = new Set<string>();
    // Cache resolved/created customers by normalized name within this run.
    const customerCache = new Map<string, string>();

    for (const row of rows) {
      const rowNumber = row.rowNumber;
      const fieldErrors: string[] = [];

      const invoiceNumber = String(row.invoiceNumber ?? "").trim();
      const customerName = String(row.customerName ?? "").trim();
      const customerPhone = String(row.customerPhone ?? "").trim();
      const amount = Number(row.amount);
      const invoiceDate = row.invoiceDate ? new Date(row.invoiceDate) : null;
      const dueDate = row.dueDate ? new Date(row.dueDate) : null;

      if (!invoiceNumber) fieldErrors.push("Invoice number is missing.");
      if (!customerName) fieldErrors.push("Customer name is missing.");
      if (!invoiceDate || isNaN(invoiceDate.getTime())) fieldErrors.push("Invoice date is missing or invalid.");
      if (!dueDate || isNaN(dueDate.getTime())) fieldErrors.push("Due date is missing or invalid.");
      if (!Number.isFinite(amount) || amount <= 0) fieldErrors.push("Amount is missing or not a positive number.");
      if (invoiceDate && dueDate && !isNaN(invoiceDate.getTime()) && !isNaN(dueDate.getTime()) && dueDate < invoiceDate) {
        fieldErrors.push("Due date is before the invoice date.");
      }

      if (fieldErrors.length > 0) {
        results.push({ rowNumber, status: "skipped", error: fieldErrors.join(" "), invoiceNumber });
        continue;
      }

      // Resolve or create the customer.
      const cacheKey = customerName.toLowerCase();
      let customerId = customerCache.get(cacheKey);
      if (!customerId) {
        const existingCust = await db
          .select({ id: customers.id })
          .from(customers)
          .where(and(eq(customers.organizationId, user.organizationId), ilike(customers.businessName, customerName)))
          .limit(1);
        if (existingCust[0]) {
          customerId = existingCust[0].id;
        } else {
          if (!customerPhone) {
            results.push({
              rowNumber,
              status: "skipped",
              error: `Customer "${customerName}" was not found, and no phone number was given to create one.`,
              invoiceNumber,
            });
            continue;
          }
          const countRows = await db
            .select({ count: sql<number>`COUNT(*)` })
            .from(customers)
            .where(eq(customers.organizationId, user.organizationId));
          const nextSeq = 1000 + (countRows[0]?.count ?? 0);
          const [created] = await db
            .insert(customers)
            .values({
              organizationId: user.organizationId,
              code: `CUST-${nextSeq}`,
              businessName: customerName,
              contactPerson: customerName,
              phone: customerPhone,
            })
            .returning();
          customerId = created.id;
        }
        customerCache.set(cacheKey, customerId);
      }

      const batchKey = `${customerId}::${invoiceNumber}`;
      if (seenInBatch.has(batchKey)) {
        results.push({
          rowNumber,
          status: "skipped",
          error: `Duplicate invoice number "${invoiceNumber}" for this customer within the uploaded file.`,
          invoiceNumber,
        });
        continue;
      }

      const dup = await db
        .select({ id: invoices.id })
        .from(invoices)
        .where(
          and(
            eq(invoices.organizationId, user.organizationId),
            eq(invoices.customerId, customerId),
            eq(invoices.invoiceNumber, invoiceNumber)
          )
        )
        .limit(1);
      if (dup.length > 0) {
        results.push({
          rowNumber,
          status: "skipped",
          error: `An invoice numbered "${invoiceNumber}" already exists for this customer.`,
          invoiceNumber,
        });
        continue;
      }

      await db.insert(invoices).values({
        organizationId: user.organizationId,
        customerId,
        invoiceNumber,
        invoiceDate: invoiceDate!,
        dueDate: dueDate!,
        amount,
        notes: row.notes ? String(row.notes) : null,
        status: dueDate!.getTime() < Date.now() ? "OVERDUE" : "UNPAID",
      });

      seenInBatch.add(batchKey);
      results.push({ rowNumber, status: "imported", invoiceNumber });
    }

    const imported = results.filter((r) => r.status === "imported").length;
    const skipped = results.filter((r) => r.status === "skipped").length;

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "invoice.import",
      entityType: "Invoice",
      detail: `Imported ${imported} invoice(s), skipped ${skipped} of ${rows.length} rows`,
    });

    return NextResponse.json({
      totalRows: rows.length,
      imported,
      skipped,
      results,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
