import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { supportTickets, supportTicketAttachments, supportTicketMessages } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { attachAuthorNames } from "@/lib/tickets-server";

// A customer can only ever open a ticket that belongs to their own
// organisation — enforced here server-side, not just by hiding the link.
async function loadOwnTicket(ticketId: string, organizationId: string) {
  const [ticket] = await db
    .select()
    .from(supportTickets)
    .where(and(eq(supportTickets.id, ticketId), eq(supportTickets.organizationId, organizationId)))
    .limit(1);
  if (!ticket) throw new ValidationError("Ticket not found.");
  return ticket;
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const { id } = await params;
    const ticket = await loadOwnTicket(id, user.organizationId);

    // Internal admin-only notes are filtered out here, server-side — never
    // sent to the client, not just hidden by a UI flag.
    const rawMessages = await db
      .select()
      .from(supportTicketMessages)
      .where(and(eq(supportTicketMessages.ticketId, id), eq(supportTicketMessages.internal, false)))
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
