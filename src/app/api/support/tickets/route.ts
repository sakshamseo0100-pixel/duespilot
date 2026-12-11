import { NextRequest, NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { supportTickets, supportTicketAttachments, supportTicketMessages } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { rateLimit } from "@/lib/rate-limit";
import { isTicketCategory, isTicketPriority } from "@/lib/tickets";
import { generateTicketNumber } from "@/lib/tickets-server";
import { getOrgSubscription } from "@/lib/subscription";
import { sendSupportTicketAlert } from "@/lib/email";

const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
];

// My Support Tickets — this organisation's tickets only, newest first.
// Strict organisation-level isolation: scoped by the logged-in user's own
// organizationId from the session, never a client-supplied id.
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const rows = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.organizationId, user.organizationId))
      .orderBy(desc(supportTickets.createdAt));

    return NextResponse.json(
      rows.map((t) => ({
        id: t.id,
        ticketNumber: t.ticketNumber,
        subject: t.subject,
        category: t.category,
        priority: t.priority,
        status: t.status,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      }))
    );
  } catch (err) {
    return errorResponse(err);
  }
}

// Raise a Support Ticket. Any authenticated org member can raise one
// (including Read-only users) — reporting a problem isn't a financial
// mutation gated by CAN_WRITE. Accepts multipart form data so the optional
// attachment travels in the same submission as the rest of the form.
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    // Duplicate-submission guard: at most one ticket per user every 5
    // seconds, on top of the client disabling the submit button while the
    // request is in flight.
    const rl = rateLimit(`ticket-create:${user.id}`, 1, 5000);
    if (!rl.allowed) {
      throw new ValidationError("Please wait a moment before submitting another ticket.");
    }

    const form = await req.formData();
    const subject = String(form.get("subject") ?? "").trim();
    const category = String(form.get("category") ?? "");
    const priority = String(form.get("priority") ?? "MEDIUM");
    const description = String(form.get("description") ?? "").trim();

    const fields: Record<string, string> = {};
    if (!subject) fields.subject = "Required.";
    if (!isTicketCategory(category)) fields.category = "Choose a valid category.";
    if (!isTicketPriority(priority)) fields.priority = "Choose a valid priority.";
    if (!description) fields.description = "Please describe what happened and what you expected.";
    if (Object.keys(fields).length > 0) {
      throw new ValidationError("Please fix the highlighted fields.", fields);
    }
    // Narrowed by the checks above, but TypeScript can't see that across
    // the fields-object pattern — re-assert here so the insert below is
    // properly typed instead of cast.
    if (!isTicketCategory(category) || !isTicketPriority(priority)) {
      throw new ValidationError("Please fix the highlighted fields.", fields);
    }

    const sub = await getOrgSubscription(user.organizationId);
    const ticketNumber = await generateTicketNumber();

    const [ticket] = await db
      .insert(supportTickets)
      .values({
        ticketNumber,
        organizationId: user.organizationId,
        createdByUserId: user.id,
        subject,
        category,
        priority,
        description,
        planKeyAtSubmission: sub.planKey,
      })
      .returning();

    // The description itself is also the first message in the thread, so
    // the ticket detail view and the admin reply thread share one feed.
    await db.insert(supportTicketMessages).values({
      ticketId: ticket.id,
      authorType: "CUSTOMER",
      authorUserId: user.id,
      body: description,
    });

    const file = form.get("attachment");
    if (file instanceof File && file.size > 0) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        throw new ValidationError("Only JPG, PNG, WEBP, HEIC or PDF files are supported.", {
          attachment: "Unsupported file type.",
        });
      }
      if (file.size > MAX_SIZE_BYTES) {
        throw new ValidationError("Attachment is too large — the limit is 10 MB.", {
          attachment: "Too large (max 10 MB).",
        });
      }
      const blob = await put(
        `support-tickets/${user.organizationId}/${ticket.id}/${Date.now()}-${file.name}`,
        file,
        { access: "public", addRandomSuffix: true }
      );
      await db.insert(supportTicketAttachments).values({
        ticketId: ticket.id,
        fileName: file.name,
        fileUrl: blob.url,
        contentType: file.type,
        sizeBytes: file.size,
        uploadedByUserId: user.id,
      });
    }

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "support_ticket.create",
      entityType: "SupportTicket",
      entityId: ticket.id,
      detail: `${ticketNumber}: ${subject}`,
    });

    // Best-effort email to the support team. If it fails, the ticket is
    // still saved — we never claim the email went out when it didn't.
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
    const emailResult = await sendSupportTicketAlert({
      ticketNumber,
      businessName: user.organizationName,
      userName: user.name,
      userEmail: user.email,
      planName: sub.planKey,
      category,
      priority,
      subject,
      description,
      adminTicketUrl: `${baseUrl}/admin/tickets/${ticket.id}`,
    }).catch((err) => ({ ok: false, error: err instanceof Error ? err.message : "Unknown error" }));

    if (!emailResult.ok) {
      console.error("[support-tickets] email alert failed:", emailResult.error);
    }

    return NextResponse.json(
      {
        id: ticket.id,
        ticketNumber: ticket.ticketNumber,
        status: ticket.status,
        emailSent: emailResult.ok,
      },
      { status: 201 }
    );
  } catch (err) {
    return errorResponse(err);
  }
}
