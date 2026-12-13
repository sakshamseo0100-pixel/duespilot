import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { disputes, customers, invoices, users } from "@/db/schema";
import { and, eq, desc } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { requireFeature } from "@/lib/subscription";

const CATEGORIES = ["QUANTITY", "QUALITY", "RATE", "BILLING", "DAMAGE", "DELIVERY", "OTHER"] as const;

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    await requireFeature(user.organizationId, "DISPUTES_MANAGEMENT");

    const status = req.nextUrl.searchParams.get("status");
    const conditions = [eq(disputes.organizationId, user.organizationId)];
    if (status) conditions.push(eq(disputes.status, status as typeof disputes.$inferSelect.status));

    const rows = await db
      .select({
        id: disputes.id,
        customerId: disputes.customerId,
        customerName: customers.businessName,
        invoiceId: disputes.invoiceId,
        invoiceNumber: invoices.invoiceNumber,
        invoiceAmount: invoices.amount,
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
      .innerJoin(customers, eq(disputes.customerId, customers.id))
      .innerJoin(invoices, eq(disputes.invoiceId, invoices.id))
      .leftJoin(users, eq(disputes.assignedToId, users.id))
      .where(and(...conditions))
      .orderBy(desc(disputes.createdAt));

    return NextResponse.json(rows);
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);
    await requireFeature(user.organizationId, "DISPUTES_MANAGEMENT");

    const body = await req.json();
    const fields: Record<string, string> = {};

    const invoiceId = String(body.invoiceId ?? "").trim();
    const category = String(body.category ?? "").toUpperCase();
    const description = String(body.description ?? "").trim();

    if (!invoiceId) fields.invoiceId = "An invoice must be selected.";
    if (!CATEGORIES.includes(category as (typeof CATEGORIES)[number])) {
      fields.category = "Select a valid dispute category.";
    }
    if (!description) fields.description = "A description is required.";
    if (Object.keys(fields).length > 0) {
      throw new ValidationError("Please fix the highlighted fields.", fields);
    }

    const invRows = await db
      .select({ id: invoices.id, customerId: invoices.customerId, status: invoices.status })
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.organizationId, user.organizationId)))
      .limit(1);
    const invoice = invRows[0];
    if (!invoice) {
      throw new ValidationError("Please fix the highlighted fields.", { invoiceId: "Invoice not found." });
    }

    const [created] = await db
      .insert(disputes)
      .values({
        organizationId: user.organizationId,
        customerId: invoice.customerId,
        invoiceId,
        category: category as (typeof CATEGORIES)[number],
        description,
        assignedToId: body.assignedToId || null,
        nextActionDate: body.nextActionDate ? new Date(body.nextActionDate) : null,
      })
      .returning();

    // Mark the invoice disputed so it's excluded from normal ageing/overdue
    // totals until resolved (spec: dispute management interacts with the
    // invoice lifecycle).
    if (invoice.status !== "CANCELLED") {
      await db.update(invoices).set({ status: "DISPUTED", updatedAt: new Date() }).where(eq(invoices.id, invoiceId));
    }

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "dispute.create",
      entityType: "Dispute",
      entityId: created.id,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
