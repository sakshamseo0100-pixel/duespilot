import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { and, eq, sql, ilike, or } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { listFieldDefs, saveValues, missingRequired, loadValuesFor } from "@/lib/custom-fields";
import { emitEvent } from "@/lib/webhooks";
import { fetchRiskInputsForOrg, computeRiskScore } from "@/lib/risk-score";
import { assertWithinLimit } from "@/lib/subscription";

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const search = req.nextUrl.searchParams.get("search")?.trim() ?? "";
    const conditions = [eq(customers.organizationId, user.organizationId)];
    if (search) {
      conditions.push(
        or(
          ilike(customers.businessName, `%${search}%`),
          ilike(customers.contactPerson, `%${search}%`),
          ilike(customers.code, `%${search}%`)
        )!
      );
    }

    // Aggregate totals per customer, computed live from invoices +
    // allocations (never hardcoded).
    const rows = await db
      .select({
        id: customers.id,
        code: customers.code,
        businessName: customers.businessName,
        contactPerson: customers.contactPerson,
        phone: customers.phone,
        email: customers.email,
        gstin: customers.gstin,
        city: customers.city,
        industry: customers.industry,
        paymentTermsDays: customers.paymentTermsDays,
        creditLimit: customers.creditLimit,
        notes: customers.notes,
        totalInvoiced: sql<number>`COALESCE((
          SELECT SUM(i.amount) FROM invoices i
          WHERE i.customer_id = "customers"."id" AND i.status != 'CANCELLED'
        ), 0)`,
        totalOutstanding: sql<number>`COALESCE((
          SELECT SUM(i.amount - COALESCE((
            SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id
          ), 0))
          FROM invoices i WHERE i.customer_id = "customers"."id" AND i.status != 'CANCELLED'
        ), 0)`,
        totalOverdue: sql<number>`COALESCE((
          SELECT SUM(i.amount - COALESCE((
            SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id
          ), 0))
          FROM invoices i
          WHERE i.customer_id = "customers"."id"
            AND i.status NOT IN ('CANCELLED','PAID','DISPUTED')
            AND i.due_date < NOW()
            AND i.amount > COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0)
        ), 0)`,
        invoiceCount: sql<number>`COALESCE((
          SELECT COUNT(*) FROM invoices i WHERE i.customer_id = "customers"."id" AND i.status != 'CANCELLED'
        ), 0)`,
      })
      .from(customers)
      .where(and(...conditions))
      .orderBy(customers.businessName);

    // Attach a live, rule-based risk score to each customer (see
    // src/lib/risk-score.ts) — one aggregate query for the whole org rather
    // than one per customer.
    const riskInputs = await fetchRiskInputsForOrg(user.organizationId);
    const riskByCustomer = new Map(riskInputs.map((r) => [r.customerId, r]));
    const withRisk = rows.map((r) => {
      const input = riskByCustomer.get(r.id);
      const risk = input
        ? computeRiskScore(input)
        : computeRiskScore({
            customerId: r.id,
            overdueInvoiceCount: 0,
            avgDaysOverdue: 0,
            paidLateCount: 0,
            paidOnTimeCount: 0,
            brokenPromiseCount: 0,
            totalOutstanding: r.totalOutstanding,
            creditLimit: r.creditLimit,
          });
      return { ...r, riskScore: risk.score, riskTier: risk.tier, riskBreakdown: risk.breakdown, riskFactors: risk.factors };
    });

    // Attach custom field values so the list can filter and show them
    // without a second round trip per row.
    const defs = await listFieldDefs(user.organizationId, "CUSTOMER");
    if (!defs.length) return NextResponse.json(withRisk);

    const values = await loadValuesFor(user.organizationId, withRisk.map((r) => r.id), defs);
    return NextResponse.json(
      withRisk.map((r) => ({ ...r, customFields: values.get(r.id) ?? {} }))
    );
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);
    await assertWithinLimit(user.organizationId, "customers");

    const body = await req.json();
    const fields: Record<string, string> = {};

    const businessName = String(body.businessName ?? "").trim();
    const contactPerson = String(body.contactPerson ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const email = body.email ? String(body.email).trim() : null;
    const gstin = body.gstin ? String(body.gstin).trim().toUpperCase() : null;

    if (!businessName) fields.businessName = "Business name is required.";
    if (!contactPerson) fields.contactPerson = "Contact person is required.";
    if (!phone) fields.phone = "Phone number is required.";
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = "Invalid email address.";
    if (gstin && !/^[0-9]{2}[A-Z0-9]{13}$/.test(gstin)) {
      fields.gstin = "GSTIN should be 15 characters (2-digit state code + PAN + entity code).";
    }

    if (Object.keys(fields).length > 0) {
      throw new ValidationError("Please fix the highlighted fields.", fields);
    }

    // Avoid duplicate customer records (spec section 7): same business name
    // + phone already present in this org.
    const dup = await db
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(
          eq(customers.organizationId, user.organizationId),
          ilike(customers.businessName, businessName),
          eq(customers.phone, phone)
        )
      )
      .limit(1);
    if (dup.length > 0) {
      throw new ValidationError("Please fix the highlighted fields.", {
        businessName: "A customer with this business name and phone already exists.",
      });
    }

    // Organisation-scoped sequential code, e.g. CUST-1000, CUST-1001...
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
        businessName,
        contactPerson,
        phone,
        email,
        gstin,
        billingAddress: body.billingAddress ? String(body.billingAddress) : null,
        city: body.city ? String(body.city) : null,
        industry: body.industry ? String(body.industry) : null,
        paymentTermsDays: Number.isFinite(Number(body.paymentTermsDays))
          ? Number(body.paymentTermsDays)
          : 30,
        creditLimit:
          body.creditLimit !== undefined && body.creditLimit !== null && body.creditLimit !== ""
            ? Number(body.creditLimit)
            : null,
        notes: body.notes ? String(body.notes) : null,
      })
      .returning();

    // Custom field values, if this org has any defined. Validated against
    // the field definitions, never trusted from the client.
    const defs = await listFieldDefs(user.organizationId, "CUSTOMER");
    if (defs.length) {
      const incoming = (body.customFields ?? {}) as Record<string, unknown>;
      const missing = missingRequired(defs, incoming);
      if (Object.keys(missing).length) {
        // The customer row is already in, so roll it back rather than
        // leaving a half-created record behind a validation error.
        await db.delete(customers).where(eq(customers.id, created.id));
        throw new ValidationError("Please fix the highlighted fields.", missing);
      }
      const saved = await saveValues(user.organizationId, created.id, defs, incoming);
      if (!saved.ok) {
        await db.delete(customers).where(eq(customers.id, created.id));
        throw new ValidationError("Please fix the highlighted fields.", saved.errors);
      }
    }

    await emitEvent(user.organizationId, "customer.created", { id: created.id, code: created.code, businessName: created.businessName, phone: created.phone, email: created.email });

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "customer.create",
      entityType: "Customer",
      entityId: created.id,
      detail: businessName,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
