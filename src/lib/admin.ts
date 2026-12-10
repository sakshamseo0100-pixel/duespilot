// Super Admin panel: role checks, entitlement grants, support-access
// sessions, suspension, and the admin-specific audit trail. Everything here
// is additional to, and never a replacement for, the purchased-plan system
// in src/lib/subscription.ts — a grant never edits organization_subscriptions
// or billing_invoices, and never fabricates a payment.
import { randomBytes, createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  organizations,
  users,
  platformAdmins,
  adminRoles,
  organisationEntitlements,
  supportAccessSessions,
  adminAuditLogs,
} from "@/db/schema";
import { AuthError, type SessionUser, type PlatformAdminRole } from "@/lib/auth";
import type { FeatureKey } from "@/lib/plans";

const SUPPORT_SESSION_COOKIE = "duespilot_support_session";
const SUPPORT_SESSION_MAX_MS = 60 * 60 * 1000; // hard cap: 60 minutes
const SUPPORT_SESSION_DEFAULT_MS = 30 * 60 * 1000; // default: 30 minutes

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("SESSION_SECRET is not set (or too short).");
  }
  return secret;
}
function sign(value: string): string {
  return `${value}.${createHmac("sha256", getSecret()).update(value).digest("hex")}`;
}
function verify(signed: string): string | null {
  const idx = signed.lastIndexOf(".");
  if (idx < 0) return null;
  const value = signed.slice(0, idx);
  const mac = signed.slice(idx + 1);
  const expected = createHmac("sha256", getSecret()).update(value).digest("hex");
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return value;
}

/** Throws unless the user is any kind of platform admin (real identity —
 * call with getRealAdminUser(), never with a support-session-swapped user). */
export function requireAnyAdmin(user: SessionUser | null): asserts user is SessionUser {
  if (!user || !user.isPlatformAdmin) {
    throw new AuthError("Platform admin access required.", 403);
  }
}

/** Throws unless the user is specifically a SUPER_ADMIN — used for
 * everything that changes subscriptions, entitlements, suspensions, or
 * other admins. SUPPORT_AGENT can inspect and start support sessions only. */
export function requireSuperAdmin(user: SessionUser | null): asserts user is SessionUser {
  requireAnyAdmin(user);
  if (user.platformAdminRole !== "SUPER_ADMIN") {
    throw new AuthError("This action requires the Super Admin role.", 403);
  }
}

export async function adminAudit(params: {
  adminUserId: string;
  targetOrganizationId?: string | null;
  action: string;
  detail?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await db.insert(adminAuditLogs).values({
    adminUserId: params.adminUserId,
    targetOrganizationId: params.targetOrganizationId ?? null,
    action: params.action,
    detail: params.detail,
    metadata: params.metadata ? JSON.stringify(params.metadata) : null,
  });
}

// ---------------------------------------------------------------------------
// Businesses list
// ---------------------------------------------------------------------------

export async function searchBusinesses(query: string | null) {
  const rows = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      source: organizations.source,
      status: organizations.status,
      phone: organizations.phone,
      createdAt: organizations.createdAt,
    })
    .from(organizations)
    .orderBy(desc(organizations.createdAt));

  const owners = await db
    .select({
      organizationId: users.organizationId,
      name: users.name,
      email: users.email,
      lastLoginAt: users.lastLoginAt,
    })
    .from(users)
    .where(eq(users.role, "OWNER"));
  const ownerByOrg = new Map(owners.map((o) => [o.organizationId, o]));

  const needle = (query ?? "").trim().toLowerCase();
  const filtered = !needle
    ? rows
    : rows.filter((r) => {
        const owner = ownerByOrg.get(r.id);
        return (
          r.name.toLowerCase().includes(needle) ||
          r.id.toLowerCase().includes(needle) ||
          (owner?.email ?? "").toLowerCase().includes(needle) ||
          (owner?.name ?? "").toLowerCase().includes(needle)
        );
      });

  return filtered.map((r) => ({ ...r, owner: ownerByOrg.get(r.id) ?? null }));
}

// ---------------------------------------------------------------------------
// Suspend / reactivate
// ---------------------------------------------------------------------------

export async function suspendOrganization(params: {
  organizationId: string;
  reason: string;
  adminUserId: string;
}): Promise<void> {
  // Never let an admin suspend the organization that is home to any active
  // platform admin — including themselves — to avoid an accidental
  // self-lockout with no other admin left to undo it.
  const [anyAdminHere] = await db
    .select({ id: platformAdmins.id })
    .from(platformAdmins)
    .innerJoin(users, eq(platformAdmins.userId, users.id))
    .where(and(eq(users.organizationId, params.organizationId), isNull(platformAdmins.revokedAt)))
    .limit(1);
  if (anyAdminHere) {
    throw new AuthError(
      "This organization is home to a platform admin account and cannot be suspended.",
      400
    );
  }

  await db
    .update(organizations)
    .set({ status: "SUSPENDED", suspendedAt: new Date(), suspendedReason: params.reason, updatedAt: new Date() })
    .where(eq(organizations.id, params.organizationId));

  await adminAudit({
    adminUserId: params.adminUserId,
    targetOrganizationId: params.organizationId,
    action: "ORG_SUSPENDED",
    detail: params.reason,
  });
}

export async function reactivateOrganization(params: {
  organizationId: string;
  adminUserId: string;
}): Promise<void> {
  await db
    .update(organizations)
    .set({ status: "ACTIVE", suspendedAt: null, suspendedReason: null, updatedAt: new Date() })
    .where(eq(organizations.id, params.organizationId));

  await adminAudit({
    adminUserId: params.adminUserId,
    targetOrganizationId: params.organizationId,
    action: "ORG_REACTIVATED",
  });
}

// ---------------------------------------------------------------------------
// Temporary entitlement grants
// ---------------------------------------------------------------------------

export async function getActiveEntitlement(organizationId: string) {
  const [row] = await db
    .select()
    .from(organisationEntitlements)
    .where(eq(organisationEntitlements.organizationId, organizationId))
    .limit(1);
  if (!row) return null;
  if (row.revokedAt) return null;
  if (row.expiresAt.getTime() < Date.now()) return null;
  return row;
}

export async function grantEntitlement(params: {
  organizationId: string;
  grantedPlanEquivalent?: "FREE" | "STARTER" | "GROWTH" | "CUSTOM" | null;
  featureKeys: FeatureKey[];
  additionalCustomerLimit?: number | null;
  additionalInvoiceLimit?: number | null;
  additionalAiMonthlyAllowance?: number | null;
  reason: string;
  expiresAt: Date;
  grantedByUserId: string;
}): Promise<void> {
  const [existing] = await db
    .select()
    .from(organisationEntitlements)
    .where(eq(organisationEntitlements.organizationId, params.organizationId))
    .limit(1);

  const values = {
    grantedPlanEquivalent: params.grantedPlanEquivalent ?? null,
    featureKeys: params.featureKeys,
    additionalCustomerLimit: params.additionalCustomerLimit ?? null,
    additionalInvoiceLimit: params.additionalInvoiceLimit ?? null,
    additionalAiMonthlyAllowance: params.additionalAiMonthlyAllowance ?? null,
    reason: params.reason,
    grantedByUserId: params.grantedByUserId,
    startsAt: new Date(),
    expiresAt: params.expiresAt,
    revokedAt: null,
    revokedByUserId: null,
    updatedAt: new Date(),
  };

  if (existing) {
    await db
      .update(organisationEntitlements)
      .set(values)
      .where(eq(organisationEntitlements.organizationId, params.organizationId));
  } else {
    await db.insert(organisationEntitlements).values({
      organizationId: params.organizationId,
      ...values,
    });
  }

  await adminAudit({
    adminUserId: params.grantedByUserId,
    targetOrganizationId: params.organizationId,
    action: "ENTITLEMENT_GRANTED",
    detail: params.reason,
    metadata: {
      grantedPlanEquivalent: params.grantedPlanEquivalent ?? null,
      featureKeys: params.featureKeys,
      additionalCustomerLimit: params.additionalCustomerLimit ?? null,
      additionalInvoiceLimit: params.additionalInvoiceLimit ?? null,
      additionalAiMonthlyAllowance: params.additionalAiMonthlyAllowance ?? null,
      expiresAt: params.expiresAt.toISOString(),
    },
  });
}

export async function revokeEntitlement(params: {
  organizationId: string;
  adminUserId: string;
}): Promise<void> {
  await db
    .update(organisationEntitlements)
    .set({ revokedAt: new Date(), revokedByUserId: params.adminUserId, updatedAt: new Date() })
    .where(eq(organisationEntitlements.organizationId, params.organizationId));

  await adminAudit({
    adminUserId: params.adminUserId,
    targetOrganizationId: params.organizationId,
    action: "ENTITLEMENT_REVOKED",
  });
}

// ---------------------------------------------------------------------------
// Account/customer/invoice limit overrides are just the additional* fields
// on the same entitlement row above — see grantEntitlement. No separate
// table: the spec's "Grant Access" interface always sets duration, reason,
// features and limit overrides together as one action, so one row (and one
// audit entry) models that faithfully.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Support access sessions
// ---------------------------------------------------------------------------

export async function startSupportSession(params: {
  adminUserId: string;
  organizationId: string;
  reason: string;
  durationMs?: number;
}): Promise<{ id: string; expiresAt: Date }> {
  const duration = Math.min(params.durationMs ?? SUPPORT_SESSION_DEFAULT_MS, SUPPORT_SESSION_MAX_MS);
  const expiresAt = new Date(Date.now() + duration);

  const [row] = await db
    .insert(supportAccessSessions)
    .values({
      adminUserId: params.adminUserId,
      organizationId: params.organizationId,
      reason: params.reason,
      expiresAt,
    })
    .returning();

  const jar = await cookies();
  jar.set(SUPPORT_SESSION_COOKIE, sign(row.id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });

  await adminAudit({
    adminUserId: params.adminUserId,
    targetOrganizationId: params.organizationId,
    action: "SUPPORT_SESSION_STARTED",
    detail: params.reason,
    metadata: { supportSessionId: row.id, expiresAt: expiresAt.toISOString() },
  });

  return { id: row.id, expiresAt };
}

export async function endSupportSession(params: {
  sessionId: string;
  adminUserId: string;
  // SUPER_ADMIN oversight path only — ends another admin's session early,
  // e.g. from the Support Sessions page. The caller must already have
  // checked requireSuperAdmin before setting this.
  force?: boolean;
}): Promise<void> {
  const [row] = await db
    .select()
    .from(supportAccessSessions)
    .where(eq(supportAccessSessions.id, params.sessionId))
    .limit(1);
  if (!row || (!params.force && row.adminUserId !== params.adminUserId)) {
    throw new AuthError("Support session not found.", 404);
  }
  if (!row.endedAt) {
    await db
      .update(supportAccessSessions)
      .set({ endedAt: new Date() })
      .where(eq(supportAccessSessions.id, params.sessionId));
    await adminAudit({
      adminUserId: params.adminUserId,
      targetOrganizationId: row.organizationId,
      action: "SUPPORT_SESSION_ENDED",
    });
  }
  const jar = await cookies();
  jar.delete(SUPPORT_SESSION_COOKIE);
}

// ---------------------------------------------------------------------------
// Expiry sweep — called once a day from the existing reminders cron (see
// src/app/api/cron/reminders/route.ts). Lazy per-request expiry already
// means an expired grant or session stops having effect the instant it
// lapses; this sweep exists only to write the audit record the spec asks
// for ("record the expiration in the audit log") and to tidy endedAt.
// ---------------------------------------------------------------------------

export async function sweepExpiredAdminGrants(): Promise<{ entitlements: number; supportSessions: number }> {
  const now = new Date();

  const expiredEntitlements = await db
    .select()
    .from(organisationEntitlements)
    .where(and(isNull(organisationEntitlements.revokedAt), sql`${organisationEntitlements.expiresAt} < ${now}`));

  for (const row of expiredEntitlements) {
    await db
      .update(organisationEntitlements)
      .set({ revokedAt: now, updatedAt: now })
      .where(eq(organisationEntitlements.id, row.id));
    await adminAudit({
      adminUserId: row.grantedByUserId,
      targetOrganizationId: row.organizationId,
      action: "ENTITLEMENT_EXPIRED",
      detail: "Temporary access expired; purchased plan entitlements restored.",
      metadata: { entitlementId: row.id },
    });
  }

  const expiredSessions = await db
    .select()
    .from(supportAccessSessions)
    .where(and(isNull(supportAccessSessions.endedAt), sql`${supportAccessSessions.expiresAt} < ${now}`));

  for (const row of expiredSessions) {
    await db
      .update(supportAccessSessions)
      .set({ endedAt: row.expiresAt })
      .where(eq(supportAccessSessions.id, row.id));
    await adminAudit({
      adminUserId: row.adminUserId,
      targetOrganizationId: row.organizationId,
      action: "SUPPORT_SESSION_EXPIRED",
    });
  }

  return { entitlements: expiredEntitlements.length, supportSessions: expiredSessions.length };
}

// ---------------------------------------------------------------------------
// Admins management
// ---------------------------------------------------------------------------

export async function listPlatformAdmins() {
  return db
    .select({
      id: platformAdmins.id,
      userId: platformAdmins.userId,
      userName: users.name,
      userEmail: users.email,
      roleId: platformAdmins.roleId,
      roleLabel: adminRoles.label,
      createdAt: platformAdmins.createdAt,
      revokedAt: platformAdmins.revokedAt,
    })
    .from(platformAdmins)
    .innerJoin(users, eq(platformAdmins.userId, users.id))
    .innerJoin(adminRoles, eq(platformAdmins.roleId, adminRoles.id))
    .where(isNull(platformAdmins.revokedAt))
    .orderBy(desc(platformAdmins.createdAt));
}

export async function addPlatformAdmin(params: {
  email: string;
  role: PlatformAdminRole;
  grantedByUserId: string;
}): Promise<void> {
  const [existingUser] = await db.select().from(users).where(eq(users.email, params.email.toLowerCase())).limit(1);
  if (!existingUser) {
    throw new AuthError("No user with that email exists. They must sign up with a regular account first.", 400);
  }

  const [existingAdmin] = await db
    .select()
    .from(platformAdmins)
    .where(eq(platformAdmins.userId, existingUser.id))
    .limit(1);

  if (existingAdmin && !existingAdmin.revokedAt) {
    throw new AuthError("This user is already a platform admin.", 400);
  }

  if (existingAdmin) {
    await db
      .update(platformAdmins)
      .set({ roleId: params.role, revokedAt: null, revokedByUserId: null, grantedByUserId: params.grantedByUserId })
      .where(eq(platformAdmins.id, existingAdmin.id));
  } else {
    await db.insert(platformAdmins).values({
      userId: existingUser.id,
      roleId: params.role,
      grantedByUserId: params.grantedByUserId,
    });
  }

  await db.update(users).set({ isPlatformAdmin: true }).where(eq(users.id, existingUser.id));

  await adminAudit({
    adminUserId: params.grantedByUserId,
    action: "ADMIN_ADDED",
    detail: `${existingUser.email} added as ${params.role}`,
    metadata: { targetUserId: existingUser.id, role: params.role },
  });
}

export async function revokePlatformAdmin(params: { userId: string; revokedByUserId: string }): Promise<void> {
  if (params.userId === params.revokedByUserId) {
    throw new AuthError("You cannot revoke your own admin access.", 400);
  }
  await db
    .update(platformAdmins)
    .set({ revokedAt: new Date(), revokedByUserId: params.revokedByUserId })
    .where(eq(platformAdmins.userId, params.userId));
  await db.update(users).set({ isPlatformAdmin: false }).where(eq(users.id, params.userId));

  await adminAudit({
    adminUserId: params.revokedByUserId,
    action: "ADMIN_REVOKED",
    metadata: { targetUserId: params.userId },
  });
}
