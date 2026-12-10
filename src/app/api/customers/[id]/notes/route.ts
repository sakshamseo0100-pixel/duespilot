import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customerNotes, customers, users } from "@/db/schema";
import { and, eq, desc } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";

// Manual timeline entries behind the customer 360 page's "Add Note" / "Log
// Call" actions — see the comment above customerNotes in src/db/schema.ts.

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const { id } = await params;

    const rows = await db
      .select({
        id: customerNotes.id,
        customerId: customerNotes.customerId,
        type: customerNotes.type,
        content: customerNotes.content,
        callOutcome: customerNotes.callOutcome,
        authorId: customerNotes.authorId,
        authorName: users.name,
        createdAt: customerNotes.createdAt,
      })
      .from(customerNotes)
      .leftJoin(users, eq(customerNotes.authorId, users.id))
      .where(and(eq(customerNotes.organizationId, user.organizationId), eq(customerNotes.customerId, id)))
      .orderBy(desc(customerNotes.createdAt));

    return NextResponse.json(rows);
  } catch (err) {
    return errorResponse(err);
  }
}

const TYPES = ["NOTE", "CALL"] as const;

export async function POST(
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

    const type = String(body.type ?? "NOTE").toUpperCase();
    const content = String(body.content ?? "").trim();
    const callOutcome = body.callOutcome ? String(body.callOutcome).trim() : null;

    if (!TYPES.includes(type as (typeof TYPES)[number])) fields.type = "Type must be NOTE or CALL.";
    if (!content) fields.content = type === "CALL" ? "Add a summary of the call." : "Note cannot be empty.";

    if (Object.keys(fields).length > 0) {
      throw new ValidationError("Please fix the highlighted fields.", fields);
    }

    const [created] = await db
      .insert(customerNotes)
      .values({
        organizationId: user.organizationId,
        customerId: id,
        authorId: user.id,
        type: type as (typeof TYPES)[number],
        content,
        callOutcome,
      })
      .returning();

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: type === "CALL" ? "customer.log_call" : "customer.add_note",
      entityType: "CustomerNote",
      entityId: created.id,
      detail: content.slice(0, 140),
    });

    return NextResponse.json({ ...created, authorName: user.name }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
