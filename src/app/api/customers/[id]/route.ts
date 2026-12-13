import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customers, invoices, payments, followUps, disputes, users } from "@/db/schema";
import { and, eq, desc } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { listFieldDefs, saveValues, loadValuesFor } from "@/lib/custom-fields";
import { computeEffectiveStatus, outstandingOf, type EffectiveStatus } from "@/lib/invoices";
import { sql } from "drizzle-orm";
import { fetchRiskInputsForOrg, computeRiskScore } from "@/lib/risk-score";
import { getPaymentBehaviour } from "@/lib/payment-behaviour";
import { hasFeature } from "@/lib/subscription";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const { id } = await params;

    const custRows = await db
      .select()
      .from(customers)
      .where(and(eq(customers.id, id), eq(customers.organizationId, user.organizationId)))
      .limit(1);
    const customer = custRows[0];
    if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

    const invRows = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        invoiceDate: invoices.invoiceDate,
        dueDate: invoices.dueDate,
        amount: invoices.amount,
        manualStatus: invoices.status,
        allocated: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = "invoices"."id"), 0)`,
      })
      .from(invoices)
      .where(eq(invoices.customerId, id))
      .orderBy(desc(invoices.invoiceDate));

    const invoiceList = invRows.map((r) => ({
      ...r,
      outstanding: outstandingOf(r.amount, r.allocated),
      status: computeEffectiveStatus({
        amount: r.amount,
        allocated: r.allocated,
        dueDate: r.dueDate,
        manualStatus: r.manualStatus as EffectiveStatus,
      }),
    }));

    const paymentRows = await db
      .select({
        id: payments.id,
        amount: payments.amount,
        paymentDate: payments.paymentDate,
        method: payments.method,
        referenceNumber: payments.referenceNumber,
        notes: payments.notes,
        createdAt: payments.createdAt,
        allocated: sql<number>`COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.payment_id = "payments"."id"), 0)`,
      })
      .from(payments)
      .where(eq(payments.customerId, id))
      .orderBy(desc(payments.paymentDate));
    const paymentHistory = paymentRows.map((p) => ({ ...p, unallocated: p.amount - p.allocated }));

    const followUpHistory = await db
      .select({
        id: followUps.id,
        invoiceId: followUps.invoiceId,
        invoiceNumber: invoices.invoiceNumber,
        status: followUps.status,
        channel: followUps.channel,
        priority: followUps.priority,
        promiseToPayDate: followUps.promiseToPayDate,
        nextAction: followUps.nextAction,
        notes: followUps.notes,
        assignedToId: followUps.assignedToId,
        assignedToName: users.name,
        lastContactAt: followUps.lastContactAt,
        createdAt: followUps.createdAt,
      })
      .from(followUps)
      .leftJoin(invoices, eq(followUps.invoiceId, invoices.id))
      .leftJoin(users, eq(followUps.assignedToId, users.id))
      .where(eq(followUps.customerId, id))
      .orderBy(desc(followUps.createdAt));

    const disputeHistory = await db
      .select({
        id: disputes.id,
        invoiceId: disputes.invoiceId,
        invoiceNumber: invoices.invoiceNumber,
        category: disputes.category,
        description: disputes.description,
        status: disputes.status,
        assignedToId: disputes.assignedToId,
        assignedToName: users.name,
        nextActionDate: disputes.nextActionDate,
        resolutionNotes: disputes.resolutionNotes,
        createdAt: disputes.createdAt,
      })
      .from(disputes)
      .leftJoin(invoices, eq(disputes.invoiceId, invoices.id))
      .leftJoin(users, eq(disputes.assignedToId, users.id))
      .where(eq(disputes.customerId, id))
      .orderBy(desc(disputes.createdAt));

    const totalOutstanding = invoiceList
      .filter((i) => i.status !== "CANCELLED")
      .reduce((s, i) => s + i.outstanding, 0);
    const totalOverdue = invoiceList
      .filter((i) => i.status === "OVERDUE")
      .reduce((s, i) => s + i.outstanding, 0);

    const riskInputs = await fetchRiskInputsForOrg(user.organizationId);
    const riskInput = riskInputs.find((r) => r.customerId === id);
    const risk = computeRiskScore(
      riskInput ?? {
        customerId: id,
        overdueInvoiceCount: 0,
        avgDaysOverdue: 0,
        paidLateCount: 0,
        paidOnTimeCount: 0,
        brokenPromiseCount: 0,
        totalOutstanding,
        creditLimit: customer.creditLimit,
      }
    );

    const paymentBehaviour = (await hasFeature(user.organizationId, "CUSTOMER_INTELLIGENCE"))
      ? await getPaymentBehaviour(id)
      : null;

    const defs = await listFieldDefs(user.organizationId, "CUSTOMER");
    const customFieldValues = defs.length
      ? (await loadValuesFor(user.organizationId, [customer.id], defs)).get(customer.id) ?? {}
      : {};

    return NextResponse.json({
      ...customer,
      invoices: invoiceList,
      payments: paymentHistory,
      followUps: followUpHistory,
      disputes: disputeHistory,
      totals: {
        totalInvoiced: invoiceList
          .filter((i) => i.status !== "CANCELLED")
          .reduce((s, i) => s + i.amount, 0),
        totalOutstanding,
        totalOverdue,
      },
      riskScore: risk.score,
      riskTier: risk.tier,
      riskBreakdown: risk.breakdown,
      riskFactors: risk.factors,
      paymentBehaviour,
      customFields: customFieldValues,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);
    const { id } = await params;

    const existing = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.id, id), eq(customers.organizationId, user.organizationId)))
      .limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    const body = await req.json();
    const fields: Record<string, string> = {};
    const updates: Partial<typeof customers.$inferInsert> = {};

    if (body.businessName !== undefined) {
      const v = String(body.businessName).trim();
      if (!v) fields.businessName = "Business name cannot be empty.";
      else updates.businessName = v;
    }
    if (body.contactPerson !== undefined) updates.contactPerson = String(body.contactPerson).trim();
    if (body.phone !== undefined) updates.phone = String(body.phone).trim();
    if (body.email !== undefined) {
      const v = String(body.email).trim();
      if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) fields.email = "Invalid email address.";
      else updates.email = v || null;
    }
    if (body.gstin !== undefined) updates.gstin = body.gstin ? String(body.gstin).toUpperCase() : null;
    if (body.billingAddress !== undefined) updates.billingAddress = body.billingAddress || null;
    if (body.city !== undefined) updates.city = body.city || null;
    if (body.industry !== undefined) updates.industry = body.industry || null;
    if (body.paymentTermsDays !== undefined) updates.paymentTermsDays = Number(body.paymentTermsDays) || 30;
    if (body.creditLimit !== undefined) {
      if (body.creditLimit === null || body.creditLimit === "") {
        updates.creditLimit = null;
      } else {
        const n = Number(body.creditLimit);
        if (!Number.isFinite(n) || n < 0) fields.creditLimit = "Credit limit must be a positive number.";
        else updates.creditLimit = n;
      }
    }
    if (body.notes !== undefined) updates.notes = body.notes || null;

    if (Object.keys(fields).length > 0) {
      throw new ValidationError("Please fix the highlighted fields.", fields);
    }

    // Custom field values. Only keys actually sent are touched, so a form
    // that predates a newly added field cannot blank it.
    if (body.customFields && typeof body.customFields === "object") {
      const defs = await listFieldDefs(user.organizationId, "CUSTOMER");
      if (defs.length) {
        const saved = await saveValues(
          user.organizationId,
          id,
          defs,
          body.customFields as Record<string, unknown>
        );
        if (!saved.ok) throw new ValidationError("Please fix the highlighted fields.", saved.errors);
      }
    }

    const [updated] = await db
      .update(customers)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "customer.update",
      entityType: "Customer",
      entityId: id,
    });

    return NextResponse.json(updated);
  } catch (err) {
    return errorResponse(err);
  }
}
