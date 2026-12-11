import { NextRequest, NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db } from "@/db";
import { supportTickets, supportTicketMessages, platformAdmins } from "@/db/schema";
import { getRealAdminUser } from "@/lib/auth";
import { requireAnyAdmin, adminAudit } from "@/lib/admin";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { notify } from "@/lib/notifications";

// Reply to the customer, or add an internal note visible only to the
// support team (body.internal = true). A customer-visible reply also moves
// the ticket to "Waiting for Customer" if it's still Open/In Progress — the
// support team is signalling the ball is back in the customer's court.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getRealAdminUser();
    requireAnyAdmin(admin);
    const { id } = await params;

    const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.id, id)).limit(1);
    if (!ticket) throw new ValidationError("Ticket not found.");

    const body = await req.json();
    const message = String(body.message ?? "").trim();
    const internal = Boolean(body.internal);
    if (!message) throw new ValidationError("Message can't be empty.", { message: "Required." });

    const [platformAdminRow] = await db
      .select({ id: platformAdmins.id })
      .from(platformAdmins)
      .where(and(eq(platformAdmins.userId, admin.id), isNull(platformAdmins.revokedAt)))
      .limit(1);

    await db.insert(supportTicketMessages).values({
      ticketId: id,
      authorType: "ADMIN",
      authorAdminId: platformAdminRow?.id ?? null,
      body: message,
      internal,
    });

    if (!internal && (ticket.status === "OPEN" || ticket.status === "IN_PROGRESS")) {
      await db
        .update(supportTickets)
        .set({ status: "WAITING_FOR_CUSTOMER", updatedAt: new Date() })
        .where(eq(supportTickets.id, id));
    }

    if (!internal) {
      await notify({
        organizationId: ticket.organizationId,
        userId: ticket.createdByUserId,
        type: "TICKET",
        title: `New reply on ticket ${ticket.ticketNumber}`,
        body: message.slice(0, 140),
        link: `/dashboard/support/tickets/${ticket.id}`,
        entityType: "SupportTicket",
        entityId: ticket.id,
      });
    }

    await adminAudit({
      adminUserId: admin.id,
      targetOrganizationId: ticket.organizationId,
      action: internal ? "support_ticket.internal_note" : "support_ticket.reply",
      detail: ticket.ticketNumber,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
