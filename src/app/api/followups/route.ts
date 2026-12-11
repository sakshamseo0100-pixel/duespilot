import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { followUps, customers, invoices, users } from "@/db/schema";
import { and, eq, desc } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { notify } from "@/lib/notifications";

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const status = req.nextUrl.searchParams.get("status");
    const conditions = [eq(followUps.organizationId, user.organizationId)];
    if (status) conditions.push(eq(followUps.status, status as typeof followUps.$inferSelect.status));

    const rows = await db
      .select({
        id: followUps.id,
        customerId: followUps.customerId,
        customerName: customers.businessName,
        invoiceId: followUps.invoiceId,
        invoiceNumber: invoices.invoiceNumber,
        status: followUps.status,
        channel: followUps.channel,
        priority: followUps.priority,
        promiseToPayDate: followUps.promiseToPayDate,
        nextAction: followUps.nextAction,
        notes: followUps.notes,
        assignedToId: followUps.assignedToId,
        assignedToName: users.name,
        lastContactAt: followUps.lastContactAt,
        createdAt: followUps.createdAt,
      })
      .from(followUps)
      .innerJoin(customers, eq(followUps.customerId, customers.id))
      .leftJoin(invoices, eq(followUps.invoiceId, invoices.id))
      .leftJoin(users, eq(followUps.assignedToId, users.id))
      .where(and(...conditions))
      .orderBy(desc(followUps.createdAt));

    return NextResponse.json(rows);
  } catch (err) {
    return errorResponse(err);
  }
}

const CHANNELS = ["EMAIL", "WHATSAPP", "PHONE_CALL", "SMS"] as const;

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);

    const body = await req.json();
    const fields: Record<string, string> = {};

    const customerId = String(body.customerId ?? "").trim();
    const channel = String(body.channel ?? "").toUpperCase();
    if (!customerId) fields.customerId = "Customer is required.";
    if (!CHANNELS.includes(channel as (typeof CHANNELS)[number])) {
      fields.channel = "Select a valid channel.";
    }
    if (Object.keys(fields).length > 0) {
      throw new ValidationError("Please fix the highlighted fields.", fields);
    }

    const [created] = await db
      .insert(followUps)
      .values({
        organizationId: user.organizationId,
        customerId,
        invoiceId: body.invoiceId || null,
        channel: channel as (typeof CHANNELS)[number],
        status: "PENDING",
        priority: body.priority ?? "Medium",
        promiseToPayDate: body.promiseToPayDate ? new Date(body.promiseToPayDate) : null,
        nextAction: body.nextAction ?? null,
        notes: body.notes ?? null,
        assignedToId: body.assignedToId || null,
      })
      .returning();

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "followup.create",
      entityType: "FollowUp",
      entityId: created.id,
    });

    if (created.assignedToId && created.assignedToId !== user.id) {
      await notify({
        organizationId: user.organizationId,
        userId: created.assignedToId,
        type: "FOLLOWUP",
        title: "A follow-up was assigned to you",
        body: created.nextAction ?? undefined,
        link: "/dashboard/followups",
        entityType: "FollowUp",
        entityId: created.id,
      });
    }

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
