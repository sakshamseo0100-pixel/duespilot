import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { db } from "@/db";
import { users } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM, hashPassword } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { emailConfigured, sendTeamInviteEmail } from "@/lib/email";
import { SITE_URL } from "@/lib/site";

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Organisation Owner",
  ADMIN: "Admin",
  FINANCE_MANAGER: "Finance Manager",
  ACCOUNTS_EXECUTIVE: "Accounts Executive",
  READ_ONLY: "Read-only User",
};

// Re-sends the invite to an existing teammate: issues a fresh temporary
// password (the old one stops working) and emails it. Same honest
// fallback as the original invite — the password is returned so the
// Owner/Admin can relay it if the email can't be delivered.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    const { id } = await params;

    if (id === user.id) {
      throw new ValidationError("Use My Profile to change your own password.");
    }

    const [target] = await db
      .select({ id: users.id, name: users.name, email: users.email, role: users.role, active: users.active })
      .from(users)
      .where(and(eq(users.id, id), eq(users.organizationId, user.organizationId)))
      .limit(1);
    if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (!target.active) {
      throw new ValidationError("Reactivate this user before resending their invite.");
    }

    const tempPassword = randomBytes(6).toString("hex");
    const passwordHash = await hashPassword(tempPassword);
    await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, id));

    let emailSent = false;
    let emailError: string | null = null;
    if (emailConfigured()) {
      const sent = await sendTeamInviteEmail({
        to: target.email,
        inviteeName: target.name,
        inviterName: user.name,
        orgName: user.organizationName,
        roleLabel: ROLE_LABELS[target.role] ?? target.role,
        temporaryPassword: tempPassword,
        loginUrl: `${SITE_URL}/login`,
      });
      emailSent = sent.ok;
      emailError = sent.ok ? null : sent.error ?? "Unknown error";
    } else {
      emailError = "No email provider is configured.";
    }

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "team.resend_invite",
      entityType: "User",
      entityId: id,
      detail: `Re-sent invite to ${target.email} (email ${emailSent ? "sent" : "not sent"})`,
    });

    return NextResponse.json({ email: target.email, temporaryPassword: tempPassword, emailSent, emailError });
  } catch (err) {
    return errorResponse(err);
  }
}
