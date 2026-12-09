import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { users, auditLogs } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM, hashPassword } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { randomBytes } from "crypto";

const ROLES = ["OWNER", "ADMIN", "FINANCE_MANAGER", "ACCOUNTS_EXECUTIVE", "READ_ONLY"] as const;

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
      .where(eq(users.organizationId, user.organizationId))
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

// Invites a teammate. Since no email-sending provider is configured yet
// (see docs/DEPLOYMENT.md), this creates the account directly with a
// generated temporary password that the Owner/Admin must relay to the
// teammate out-of-band, rather than pretending an invite email was sent.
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

    return NextResponse.json(
      {
        id: created.id,
        name: created.name,
        email: created.email,
        role: created.role,
        temporaryPassword: tempPassword,
      },
      { status: 201 }
    );
  } catch (err) {
    return errorResponse(err);
  }
}
