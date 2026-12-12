import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { invoices, customers, paymentAllocations, payments, invoiceAttachments } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { listFieldDefs, saveValues } from "@/lib/custom-fields";
import { computeEffectiveStatus, outstandingOf, type EffectiveStatus } from "@/lib/invoices";

async function loadInvoice(id: string, organizationId: string) {
  const rows = await db
    .select({
      id: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      customerId: invoices.customerId,
      customerName: customers.businessName,
      invoiceDate: invoices.invoiceDate,
      dueDate: invoices.dueDate,
      amount: invoices.amount,
      manualStatus: invoices.status,
      notes: invoices.notes,
      cancelledAt: invoices.cancelledAt,
      cancelReason: invoices.cancelReason,
      createdAt: invoices.createdAt,
      updatedAt: invoices.updatedAt,
    })
    .from(invoices)
    .innerJoin(customers, eq(invoices.customerId, customers.id))
    .where(and(eq(invoices.id, id), eq(invoices.organizationId, organizationId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const { id } = await params;

    const invoice = await loadInvoice(id, user.organizationId);
    if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

    const history = await db
      .select({
        allocationId: paymentAllocations.id,
        amount: paymentAllocations.amount,
        paymentId: payments.id,
        paymentDate: payments.paymentDate,
        method: payments.method,
        referenceNumber: payments.referenceNumber,
        notes: payments.notes,
      })
      .from(paymentAllocations)
      .innerJoin(payments, eq(paymentAllocations.paymentId, payments.id))
      .where(eq(paymentAllocations.invoiceId, id))
      .orderBy(payments.paymentDate);

    const allocated = history.reduce((s, h) => s + h.amount, 0);
    const status = computeEffectiveStatus({
      amount: invoice.amount,
      allocated,
      dueDate: invoice.dueDate,
      manualStatus: invoice.manualStatus as EffectiveStatus,
    });

    const attachments = await db
      .select({
        id: invoiceAttachments.id,
        fileName: invoiceAttachments.fileName,
        fileUrl: invoiceAttachments.fileUrl,
        contentType: invoiceAttachments.contentType,
        sizeBytes: invoiceAttachments.sizeBytes,
        uploadedAt: invoiceAttachments.uploadedAt,
      })
      .from(invoiceAttachments)
      .where(eq(invoiceAttachments.invoiceId, id))
      .orderBy(invoiceAttachments.uploadedAt);

    return NextResponse.json({
      ...invoice,
      allocated,
      outstanding: outstandingOf(invoice.amount, allocated),
      status,
      paymentHistory: history,
      attachments,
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

    const existing = await loadInvoice(id, user.organizationId);
    if (!existing) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    if (existing.manualStatus === "CANCELLED") {
      throw new ValidationError("This invoice is cancelled and cannot be edited.");
    }

    const body = await req.json();
    const updates: Partial<typeof invoices.$inferInsert> = {};
    const fields: Record<string, string> = {};

    if (body.invoiceNumber !== undefined) {
      const v = String(body.invoiceNumber).trim();
      if (!v) fields.invoiceNumber = "Invoice number cannot be empty.";
      else updates.invoiceNumber = v;
    }
    if (body.amount !== undefined) {
      const v = Number(body.amount);
      if (!Number.isFinite(v) || v <= 0) fields.amount = "Amount must be a positive number.";
      else updates.amount = v;
    }
    if (body.invoiceDate !== undefined) {
      const d = new Date(body.invoiceDate);
      if (isNaN(d.getTime())) fields.invoiceDate = "Invalid invoice date.";
      else updates.invoiceDate = d;
    }
    if (body.dueDate !== undefined) {
      const d = new Date(body.dueDate);
      if (isNaN(d.getTime())) fields.dueDate = "Invalid due date.";
      else updates.dueDate = d;
    }
    if (body.notes !== undefined) updates.notes = body.notes ? String(body.notes) : null;

    if (Object.keys(fields).length > 0) {
      throw new ValidationError("Please fix the highlighted fields.", fields);
    }

    // Duplicate-number re-check if the number is changing.
    if (updates.invoiceNumber && updates.invoiceNumber !== existing.invoiceNumber) {
      const dup = await db
        .select({ id: invoices.id })
        .from(invoices)
        .where(
          and(
            eq(invoices.organizationId, user.organizationId),
            eq(invoices.customerId, existing.customerId),
            eq(invoices.invoiceNumber, updates.invoiceNumber)
          )
        )
        .limit(1);
      if (dup.length > 0) {
        throw new ValidationError("Please fix the highlighted fields.", {
          invoiceNumber: "An invoice with this number already exists for this customer.",
        });
      }
    }

    // Explicit status actions: cancel / mark disputed / clear dispute.
    if (body.action === "cancel") {
      const reason = String(body.cancelReason ?? "").trim();
      if (!reason) {
        throw new ValidationError("Please fix the highlighted fields.", {
          cancelReason: "A reason is required to cancel an invoice.",
        });
      }
      const allocatedRows = await db
        .select({ total: sql<number>`COALESCE(SUM(${paymentAllocations.amount}), 0)` })
        .from(paymentAllocations)
        .where(eq(paymentAllocations.invoiceId, id));
      if ((allocatedRows[0]?.total ?? 0) > 0) {
        throw new ValidationError(
          "This invoice has payments allocated to it and cannot be cancelled. Reverse the payment allocation first."
        );
      }
      updates.status = "CANCELLED";
      updates.cancelledAt = new Date();
      updates.cancelReason = reason;
    }

    const [updated] = await db
      .update(invoices)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(invoices.id, id))
      .returning();

    if (body.customFields && typeof body.customFields === "object") {
      const defs = await listFieldDefs(user.organizationId, "INVOICE");
      if (defs.length) {
        const saved = await saveValues(user.organizationId, id, defs, body.customFields as Record<string, unknown>);
        if (!saved.ok) throw new ValidationError("Please fix the highlighted fields.", saved.errors);
      }
    }

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: body.action === "cancel" ? "invoice.cancel" : "invoice.update",
      entityType: "Invoice",
      entityId: id,
    });

    return NextResponse.json(updated);
  } catch (err) {
    return errorResponse(err);
  }
}
