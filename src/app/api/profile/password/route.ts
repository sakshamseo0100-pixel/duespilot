import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";

// Change (or, for a Google-only account with no password yet, set) the
// logged-in user's own password. Goes through the existing bcrypt
// hash/verify helpers in src/lib/auth.ts — no new auth mechanism.
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const body = await req.json();
    const currentPassword = String(body.currentPassword ?? "");
    const newPassword = String(body.newPassword ?? "");

    if (newPassword.length < 8) {
      throw new ValidationError("Please fix the highlighted fields.", {
        newPassword: "New password must be at least 8 characters.",
      });
    }

    const [row] = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1);

    if (row?.passwordHash) {
      // Already has a password — must prove they know the current one.
      const ok = await verifyPassword(currentPassword, row.passwordHash);
      if (!ok) {
        throw new ValidationError("Please fix the highlighted fields.", {
          currentPassword: "Current password is incorrect.",
        });
      }
    }
    // If there's no existing password hash (a Google-only account), this is
    // "set a password" rather than "change", so no current-password check.

    const newHash = await hashPassword(newPassword);
    await db.update(users).set({ passwordHash: newHash, updatedAt: new Date() }).where(eq(users.id, user.id));

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "user.password.change",
      entityType: "User",
      entityId: user.id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
