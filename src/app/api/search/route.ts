import { NextRequest, NextResponse } from "next/server";
import { and, eq, ilike, or, desc } from "drizzle-orm";
import { db } from "@/db";
import { customers, invoices } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";

// Global search — customers and invoices, this organisation only. Kept
// deliberately simple (ILIKE, not full-text search) since the realistic
// data volumes here (tens to low hundreds of records per org) don't need
// anything heavier yet.
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
    if (q.length < 2) {
      return NextResponse.json({ customers: [], invoices: [] });
    }

    const needle = `%${q}%`;

    const [customerRows, invoiceRows] = await Promise.all([
      db
        .select({ id: customers.id, businessName: customers.businessName, code: customers.code })
        .from(customers)
        .where(
          and(
            eq(customers.organizationId, user.organizationId),
            or(ilike(customers.businessName, needle), ilike(customers.code, needle))
          )
        )
        .orderBy(desc(customers.createdAt))
        .limit(8),
      db
        .select({
          id: invoices.id,
          invoiceNumber: invoices.invoiceNumber,
          customerId: invoices.customerId,
          amount: invoices.amount,
          status: invoices.status,
        })
        .from(invoices)
        .where(and(eq(invoices.organizationId, user.organizationId), ilike(invoices.invoiceNumber, needle)))
        .orderBy(desc(invoices.createdAt))
        .limit(8),
    ]);

    return NextResponse.json({ customers: customerRows, invoices: invoiceRows });
  } catch (err) {
    return errorResponse(err);
  }
}
