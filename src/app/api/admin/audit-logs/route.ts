import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLogs, users, organizations } from "@/db/schema";
import { getRealAdminUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";
import { requireAnyAdmin } from "@/lib/admin";

export async function GET(req: NextRequest) {
  try {
    const user = await getRealAdminUser();
    requireAnyAdmin(user);

    const orgId = req.nextUrl.searchParams.get("organizationId");

    const rows = await db
      .select({
        id: adminAuditLogs.id,
        adminUserId: adminAuditLogs.adminUserId,
        adminName: users.name,
        targetOrganizationId: adminAuditLogs.targetOrganizationId,
        targetOrganizationName: organizations.name,
        action: adminAuditLogs.action,
        detail: adminAuditLogs.detail,
        metadata: adminAuditLogs.metadata,
        createdAt: adminAuditLogs.createdAt,
      })
      .from(adminAuditLogs)
      .innerJoin(users, eq(adminAuditLogs.adminUserId, users.id))
      .leftJoin(organizations, eq(adminAuditLogs.targetOrganizationId, organizations.id))
      .where(orgId ? eq(adminAuditLogs.targetOrganizationId, orgId) : undefined)
      .orderBy(desc(adminAuditLogs.createdAt))
      .limit(200);

    return NextResponse.json({ logs: rows });
  } catch (err) {
    return errorResponse(err);
  }
}
