import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, or, ilike } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { supportTickets, organizations, users, platformAdmins } from "@/db/schema";
import { getRealAdminUser } from "@/lib/auth";
import { requireAnyAdmin } from "@/lib/admin";
import { errorResponse } from "@/lib/api-helpers";
import { isTicketStatus, isTicketCategory, isTicketPriority } from "@/lib/tickets";

const assigneeUser = alias(users, "assignee_user");

// Super Admin ticket list — every organisation's tickets, searchable and
// filterable. Unlike the customer-facing route, this intentionally is not
// scoped to one organizationId: the whole point is a cross-tenant support
// queue.
export async function GET(req: NextRequest) {
  try {
    const admin = await getRealAdminUser();
    requireAnyAdmin(admin);

    const { searchParams } = req.nextUrl;
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();
    const status = searchParams.get("status");
    const category = searchParams.get("category");
    const priority = searchParams.get("priority");

    const conditions = [];
    if (status && isTicketStatus(status)) conditions.push(eq(supportTickets.status, status));
    if (category && isTicketCategory(category)) conditions.push(eq(supportTickets.category, category));
    if (priority && isTicketPriority(priority)) conditions.push(eq(supportTickets.priority, priority));
    if (q) {
      conditions.push(
        or(
          ilike(supportTickets.ticketNumber, `%${q}%`),
          ilike(organizations.name, `%${q}%`),
          ilike(users.email, `%${q}%`),
          ilike(supportTickets.subject, `%${q}%`)
        )
      );
    }

    const rows = await db
      .select({
        id: supportTickets.id,
        ticketNumber: supportTickets.ticketNumber,
        subject: supportTickets.subject,
        category: supportTickets.category,
        priority: supportTickets.priority,
        status: supportTickets.status,
        createdAt: supportTickets.createdAt,
        updatedAt: supportTickets.updatedAt,
        organizationId: supportTickets.organizationId,
        organizationName: organizations.name,
        createdByName: users.name,
        createdByEmail: users.email,
        planKeyAtSubmission: supportTickets.planKeyAtSubmission,
        assignedToAdminId: supportTickets.assignedToAdminId,
        assignedToName: assigneeUser.name,
      })
      .from(supportTickets)
      .innerJoin(organizations, eq(supportTickets.organizationId, organizations.id))
      .innerJoin(users, eq(supportTickets.createdByUserId, users.id))
      .leftJoin(platformAdmins, eq(supportTickets.assignedToAdminId, platformAdmins.id))
      .leftJoin(assigneeUser, eq(platformAdmins.userId, assigneeUser.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(supportTickets.createdAt))
      .limit(300);

    return NextResponse.json(rows);
  } catch (err) {
    return errorResponse(err);
  }
}
