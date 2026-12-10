import { NextResponse } from "next/server";
import { db } from "@/db";
import { reminderLogs, customers, invoices } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const rows = await db
      .select({
        id: reminderLogs.id,
        invoiceId: reminderLogs.invoiceId,
        invoiceNumber: invoices.invoiceNumber,
        customerId: reminderLogs.customerId,
        customerName: customers.businessName,
        type: reminderLogs.type,
        daysOffset: reminderLogs.daysOffset,
        channel: reminderLogs.channel,
        status: reminderLogs.status,
        recipientEmail: reminderLogs.recipientEmail,
        errorMessage: reminderLogs.errorMessage,
        sentAt: reminderLogs.sentAt,
      })
      .from(reminderLogs)
      .innerJoin(invoices, eq(reminderLogs.invoiceId, invoices.id))
      .innerJoin(customers, eq(reminderLogs.customerId, customers.id))
      .where(and(eq(reminderLogs.organizationId, user.organizationId)))
      .orderBy(desc(reminderLogs.sentAt))
      .limit(100);

    return NextResponse.json(rows);
  } catch (err) {
    return errorResponse(err);
  }
}
