import { NextRequest, NextResponse } from "next/server";
import { emailConfigured, sendTeamInviteEmail } from "@/lib/email";
import { SITE_URL } from "@/lib/site";
import { db } from "@/db";
import { users, auditLogs } from "@/db/schema";
import { eq, desc, and, notLike } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM, hashPassword } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { randomBytes } from "crypto";

const ROLES = ["OWNER", "ADMIN", "FINANCE_MANAGER", "ACCOUNTS_EXECUTIVE", "READ_ONLY"] as const;
const ROLE_LABELS: Record<(typeof ROLES)[number], string> = {
  OWNER: "Organisation Owner",
  ADMIN: "Admin",
  FINANCE_MANAGER: "Finance Manager",
  ACCOUNTS_EXECUTIVE: "Accounts Executive",
  READ_ONLY: "Read-only User",
};

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        active: users.active,
        createdAt: users.createdAt,
      })
      .from(users)
      // Removed users keep their row (history, audit trail) but are hidden —
      // see DELETE in ./[id]/route.ts for how the email gets tombstoned.
      .where(and(eq(users.organizationId, user.organizationId), notLike(users.email, "removed-%@removed.invalid")))
      .orderBy(users.name);

    const recentActivity = await db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        detail: auditLogs.detail,
        createdAt: auditLogs.createdAt,
        userId: auditLogs.userId,
      })
      .from(auditLogs)
      .where(eq(auditLogs.organizationId, user.organizationId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(25);

    return NextResponse.json({ users: rows, recentActivity });
  } catch (err) {
    return errorResponse(err);
  }
}

// Invites a teammate: creates the account with a generated temporary
// password, then emails it to them when an email provider is configured.
// The response always carries the temporary password too, so the
// Owner/Admin can relay it out-of-band when no provider is set up or the
// send fails — the UI says plainly which of those happened.
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);

    const body = await req.json();
    const fields: Record<string, string> = {};
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const role = String(body.role ?? "").toUpperCase();

    if (!name) fields.name = "Name is required.";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = "A valid email is required.";
    if (!ROLES.includes(role as (typeof ROLES)[number])) fields.role = "Select a valid role.";
    if (Object.keys(fields).length > 0) {
      throw new ValidationError("Please fix the highlighted fields.", fields);
    }

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) {
      throw new ValidationError("Please fix the highlighted fields.", { email: "A user with this email already exists." });
    }

    const tempPassword = randomBytes(6).toString("hex");
    const passwordHash = await hashPassword(tempPassword);

    const [created] = await db
      .insert(users)
      .values({
        organizationId: user.organizationId,
        name,
        email,
        passwordHash,
        role: role as (typeof ROLES)[number],
      })
      .returning();

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "team.invite",
      entityType: "User",
      entityId: created.id,
      detail: `Invited ${email} as ${role}`,
    });

    let emailSent = false;
    let emailError: string | null = null;
    if (emailConfigured()) {
      const sent = await sendTeamInviteEmail({
        to: created.email,
        inviteeName: created.name,
        inviterName: user.name,
        orgName: user.organizationName,
        roleLabel: ROLE_LABELS[created.role],
        temporaryPassword: tempPassword,
        loginUrl: `${SITE_URL}/login`,
      });
      emailSent = sent.ok;
      emailError = sent.ok ? null : sent.error ?? "Unknown error";
    } else {
      emailError = "No email provider is configured.";
    }

    return NextResponse.json(
      {
        id: created.id,
        name: created.name,
        email: created.email,
        role: created.role,
        temporaryPassword: tempPassword,
        emailSent,
        emailError,
      },
      { status: 201 }
    );
  } catch (err) {
    return errorResponse(err);
  }
}
