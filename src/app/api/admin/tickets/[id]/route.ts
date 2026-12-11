import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  supportTickets,
  supportTicketAttachments,
  supportTicketMessages,
  organizations,
  users,
} from "@/db/schema";
import { getRealAdminUser } from "@/lib/auth";
import { requireAnyAdmin, adminAudit } from "@/lib/admin";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { notify } from "@/lib/notifications";
import { isTicketStatus } from "@/lib/tickets";
import { attachAuthorNames } from "@/lib/tickets-server";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getRealAdminUser();
    requireAnyAdmin(admin);
    const { id } = await params;

    const [ticket] = await db
      .select({
        id: supportTickets.id,
        ticketNumber: supportTickets.ticketNumber,
        subject: supportTickets.subject,
        category: supportTickets.category,
        priority: supportTickets.priority,
        description: supportTickets.description,
        status: supportTickets.status,
        createdAt: supportTickets.createdAt,
        updatedAt: supportTickets.updatedAt,
        resolvedAt: supportTickets.resolvedAt,
        organizationId: supportTickets.organizationId,
        organizationName: organizations.name,
        createdByUserId: supportTickets.createdByUserId,
        createdByName: users.name,
        createdByEmail: users.email,
        planKeyAtSubmission: supportTickets.planKeyAtSubmission,
        assignedToAdminId: supportTickets.assignedToAdminId,
      })
      .from(supportTickets)
      .innerJoin(organizations, eq(supportTickets.organizationId, organizations.id))
      .innerJoin(users, eq(supportTickets.createdByUserId, users.id))
      .where(eq(supportTickets.id, id))
      .limit(1);
    if (!ticket) throw new ValidationError("Ticket not found.");

    // Admins see everything, including internal-only notes.
    const rawMessages = await db
      .select()
      .from(supportTicketMessages)
      .where(eq(supportTicketMessages.ticketId, id))
      .orderBy(asc(supportTicketMessages.createdAt));
    const messages = await attachAuthorNames(rawMessages);

    const attachments = await db
      .select()
      .from(supportTicketAttachments)
      .where(eq(supportTicketAttachments.ticketId, id))
      .orderBy(asc(supportTicketAttachments.createdAt));

    return NextResponse.json({ ticket, messages, attachments });
  } catch (err) {
    return errorResponse(err);
  }
}

// Change status and/or assignment. Any change is recorded both as a system
// message (visible to the customer in their ticket thread, unless it's an
// assignment change — which is internal-only) and in the platform admin
// audit trail, and the customer is notified of a status change.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getRealAdminUser();
    requireAnyAdmin(admin);
    const { id } = await params;

    const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.id, id)).limit(1);
    if (!ticket) throw new ValidationError("Ticket not found.");

    const body = await req.json();
    const updates: Partial<typeof supportTickets.$inferInsert> = { updatedAt: new Date() };

    if (body.status !== undefined) {
      if (typeof body.status !== "string" || !isTicketStatus(body.status)) {
        throw new ValidationError("Invalid status.", { status: "Invalid." });
      }
      updates.status = body.status;
      if (body.status === "RESOLVED" || body.status === "CLOSED") {
        updates.resolvedAt = new Date();
      } else {
        updates.resolvedAt = null;
      }
    }
    if (body.assignedToAdminId !== undefined) {
      updates.assignedToAdminId = body.assignedToAdminId || null;
    }

    await db.update(supportTickets).set(updates).where(eq(supportTickets.id, id));

    if (body.status !== undefined && body.status !== ticket.status) {
      await db.insert(supportTicketMessages).values({
        ticketId: id,
        authorType: "SYSTEM",
        body: `Status changed from ${ticket.status.replace(/_/g, " ")} to ${body.status.replace(/_/g, " ")}.`,
      });
      await notify({
        organizationId: ticket.organizationId,
        userId: ticket.createdByUserId,
        type: "TICKET",
        title: `Ticket ${ticket.ticketNumber} updated`,
        body: `Status changed to ${body.status.replace(/_/g, " ")}.`,
        link: `/dashboard/support/tickets/${ticket.id}`,
        entityType: "SupportTicket",
        entityId: ticket.id,
      });
    }
    if (body.assignedToAdminId !== undefined && body.assignedToAdminId !== ticket.assignedToAdminId) {
      await db.insert(supportTicketMessages).values({
        ticketId: id,
        authorType: "SYSTEM",
        body: body.assignedToAdminId ? "Ticket assigned to a team member." : "Ticket unassigned.",
        internal: true,
      });
    }

    await adminAudit({
      adminUserId: admin.id,
      targetOrganizationId: ticket.organizationId,
      action: "support_ticket.update",
      detail: `${ticket.ticketNumber}: ${JSON.stringify(body)}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
