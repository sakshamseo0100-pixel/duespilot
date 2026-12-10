import { NextResponse } from "next/server";
import { desc, eq, count } from "drizzle-orm";
import { db } from "@/db";
import {
  organizations,
  users,
  customers,
  invoices,
  organisationEntitlements,
  supportAccessSessions,
  adminAuditLogs,
  auditLogs,
} from "@/db/schema";
import { getRealAdminUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { requireAnyAdmin } from "@/lib/admin";
import { getOrgSubscription } from "@/lib/subscription";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getRealAdminUser();
    requireAnyAdmin(user);
    const { id } = await params;

    const [org] = await db.select().from(organizations).where(eq(organizations.id, id)).limit(1);
    if (!org) throw new ValidationError("Organization not found.");

    const [sub, team, [custCount], [invCount], entitlementHistory, supportSessions, adminActions, orgAuditLogs] =
      await Promise.all([
        getOrgSubscription(id),
        db.select().from(users).where(eq(users.organizationId, id)),
        db.select({ n: count() }).from(customers).where(eq(customers.organizationId, id)),
        db.select({ n: count() }).from(invoices).where(eq(invoices.organizationId, id)),
        db
          .select()
          .from(organisationEntitlements)
          .where(eq(organisationEntitlements.organizationId, id))
          .orderBy(desc(organisationEntitlements.createdAt))
          .limit(1),
        db
          .select({
            id: supportAccessSessions.id,
            adminUserId: supportAccessSessions.adminUserId,
            adminName: users.name,
            reason: supportAccessSessions.reason,
            startedAt: supportAccessSessions.startedAt,
            expiresAt: supportAccessSessions.expiresAt,
            endedAt: supportAccessSessions.endedAt,
          })
          .from(supportAccessSessions)
          .innerJoin(users, eq(supportAccessSessions.adminUserId, users.id))
          .where(eq(supportAccessSessions.organizationId, id))
          .orderBy(desc(supportAccessSessions.startedAt))
          .limit(20),
        db
          .select({
            id: adminAuditLogs.id,
            adminName: users.name,
            action: adminAuditLogs.action,
            detail: adminAuditLogs.detail,
            createdAt: adminAuditLogs.createdAt,
          })
          .from(adminAuditLogs)
          .innerJoin(users, eq(adminAuditLogs.adminUserId, users.id))
          .where(eq(adminAuditLogs.targetOrganizationId, id))
          .orderBy(desc(adminAuditLogs.createdAt)),
        db
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.organizationId, id))
          .orderBy(desc(auditLogs.createdAt))
          .limit(30),
      ]);

    const owner = team.find((t) => t.role === "OWNER") ?? null;

    return NextResponse.json({
      organization: {
        id: org.id,
        name: org.name,
        phone: org.phone,
        source: org.source,
        status: org.status,
        suspendedAt: org.suspendedAt,
        suspendedReason: org.suspendedReason,
        createdAt: org.createdAt,
      },
      owner: owner ? { name: owner.name, email: owner.email, lastLoginAt: owner.lastLoginAt } : null,
      team: team.map((t) => ({
        id: t.id,
        name: t.name,
        email: t.email,
        role: t.role,
        active: t.active,
        lastLoginAt: t.lastLoginAt,
      })),
      subscription: sub,
      activeEntitlement: entitlementHistory[0] && !entitlementHistory[0].revokedAt && entitlementHistory[0].expiresAt.getTime() > Date.now() ? entitlementHistory[0] : null,
      counts: { customers: custCount?.n ?? 0, invoices: invCount?.n ?? 0 },
      supportSessions,
      activityLog: [
        ...adminActions.map((n) => ({
          kind: "admin_action" as const,
          actor: n.adminName,
          action: n.action,
          detail: n.detail,
          createdAt: n.createdAt,
        })),
        ...orgAuditLogs.map((a) => ({
          kind: "org_action" as const,
          actor: null as string | null,
          action: a.action,
          detail: a.detail,
          createdAt: a.createdAt,
        })),
      ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
