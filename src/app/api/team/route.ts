import { NextRequest, NextResponse } from "next/server";
import { emailConfigured, sendTeamInviteEmail } from "@/lib/email";
import { SITE_URL } from "@/lib/site";
import { db } from "@/db";
import { users, auditLogs, customers, invoices } from "@/db/schema";
import { eq, desc, and, notLike, ne, sql } from "drizzle-orm";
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

    const existing = await db
      .select({ id: users.id, organizationId: users.organizationId })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing.length > 0) {
      const ex = existing[0];
      if (ex.organizationId === user.organizationId) {
        throw new ValidationError("Please fix the highlighted fields.", {
          email: "This person is already on your team.",
        });
      }

      // The email belongs to someone in a different organisation — most
      // often a prospect who signed themselves up for a trial and is now
      // being invited in to see this org's dashboard. Moving them in is
      // safe only when their current organisation has no real business
      // data and no other teammates; otherwise this would silently orphan
      // someone else's real work, so we refuse and say why instead of
      // guessing.
      const [[custCount], [invCount], [otherMembers]] = await Promise.all([
        db.select({ n: sql<number>`count(*)` }).from(customers).where(eq(customers.organizationId, ex.organizationId)),
        db.select({ n: sql<number>`count(*)` }).from(invoices).where(eq(invoices.organizationId, ex.organizationId)),
        db
          .select({ n: sql<number>`count(*)` })
          .from(users)
          .where(and(eq(users.organizationId, ex.organizationId), ne(users.id, ex.id))),
      ]);
      const safeToMove = Number(custCount.n) === 0 && Number(invCount.n) === 0 && Number(otherMembers.n) === 0;

      if (!safeToMove) {
        throw new ValidationError("Please fix the highlighted fields.", {
          email:
            "This email already has an account with other data in a different organisation, so it can't be added here automatically. Ask them to sign up with a different email, or remove that account first.",
        });
      }

      const [moved] = await db
        .update(users)
        .set({ organizationId: user.organizationId, role: role as (typeof ROLES)[number], name, updatedAt: new Date() })
        .where(eq(users.id, ex.id))
        .returning();

      await audit({
        organizationId: user.organizationId,
        userId: user.id,
        action: "team.move_in",
        entityType: "User",
        entityId: moved.id,
        detail: `Added existing account ${email} in from another (empty, trial) organisation, as ${role}`,
      });

      return NextResponse.json(
        {
          id: moved.id,
          name: moved.name,
          email: moved.email,
          role: moved.role,
          moved: true,
          temporaryPassword: null,
          emailSent: false,
          emailError: null,
        },
        { status: 200 }
      );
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
        moved: false,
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
