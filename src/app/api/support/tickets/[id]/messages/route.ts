import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { supportTickets, supportTicketMessages } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";

// Customer adds additional information to their own ticket. If DuesPilot's
// team was waiting on the customer (status WAITING_FOR_CUSTOMER), replying
// moves it back to IN_PROGRESS automatically — the customer never has to
// know the internal status model to be heard.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const { id } = await params;

    const [ticket] = await db
      .select()
      .from(supportTickets)
      .where(and(eq(supportTickets.id, id), eq(supportTickets.organizationId, user.organizationId)))
      .limit(1);
    if (!ticket) throw new ValidationError("Ticket not found.");

    const body = await req.json();
    const message = String(body.message ?? "").trim();
    if (!message) throw new ValidationError("Message can't be empty.", { message: "Required." });

    await db.insert(supportTicketMessages).values({
      ticketId: id,
      authorType: "CUSTOMER",
      authorUserId: user.id,
      body: message,
    });

    if (ticket.status === "WAITING_FOR_CUSTOMER") {
      await db
        .update(supportTickets)
        .set({ status: "IN_PROGRESS", updatedAt: new Date() })
        .where(eq(supportTickets.id, id));
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
