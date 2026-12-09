import { NextRequest, NextResponse } from "next/server";
import { put, del } from "@vercel/blob";
import { db } from "@/db";
import { invoices, invoiceAttachments } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";

const MAX_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

async function assertInvoiceInOrg(id: string, organizationId: string) {
  const rows = await db
    .select({ id: invoices.id })
    .from(invoices)
    .where(and(eq(invoices.id, id), eq(invoices.organizationId, organizationId)))
    .limit(1);
  if (rows.length === 0) {
    throw new ValidationError("Invoice not found.");
  }
}

// Uploads a photo/scan of an invoice (e.g. a physical bill photographed on a
// phone) to Vercel Blob and records it against the invoice.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);
    const { id } = await params;
    await assertInvoiceInOrg(id, user.organizationId);

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      throw new ValidationError("No file was provided.");
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      throw new ValidationError("Only JPG, PNG, WEBP or HEIC images are supported.");
    }
    if (file.size > MAX_SIZE_BYTES) {
      throw new ValidationError("Image is too large — the limit is 8 MB.");
    }

    const blob = await put(
      `invoices/${user.organizationId}/${id}/${Date.now()}-${file.name}`,
      file,
      { access: "public", addRandomSuffix: true }
    );

    const [created] = await db
      .insert(invoiceAttachments)
      .values({
        invoiceId: id,
        fileName: file.name,
        fileUrl: blob.url,
        contentType: file.type,
        sizeBytes: file.size,
        uploadedByUserId: user.id,
      })
      .returning();

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "invoice.attachment.add",
      entityType: "Invoice",
      entityId: id,
      detail: file.name,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);
    const { id } = await params;
    await assertInvoiceInOrg(id, user.organizationId);

    const attachmentId = req.nextUrl.searchParams.get("attachmentId");
    if (!attachmentId) {
      throw new ValidationError("attachmentId is required.");
    }

    const [existing] = await db
      .select()
      .from(invoiceAttachments)
      .where(and(eq(invoiceAttachments.id, attachmentId), eq(invoiceAttachments.invoiceId, id)))
      .limit(1);
    if (!existing) {
      return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
    }

    await db.delete(invoiceAttachments).where(eq(invoiceAttachments.id, attachmentId));
    try {
      await del(existing.fileUrl);
    } catch {
      // Blob may already be gone — the DB row is the source of truth for the UI.
    }

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "invoice.attachment.remove",
      entityType: "Invoice",
      entityId: id,
      detail: existing.fileName,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
