import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const [row] = await db
      .select({
        name: users.name,
        email: users.email,
        phone: users.phone,
        designation: users.designation,
        avatarUrl: users.avatarUrl,
        hasPassword: users.passwordHash,
      })
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1);

    return NextResponse.json({
      name: row?.name ?? user.name,
      email: row?.email ?? user.email,
      phone: row?.phone ?? null,
      designation: row?.designation ?? null,
      avatarUrl: row?.avatarUrl ?? null,
      // A Google-only account has no password set — the UI uses this to
      // offer "Set a password" instead of "Change password".
      hasPassword: Boolean(row?.hasPassword),
    });
  } catch (err) {
    return errorResponse(err);
  }
}

// Updates the logged-in user's own profile fields. Email is intentionally
// not editable here — it's the login identifier and changing it safely
// needs its own re-verification flow, which doesn't exist yet; see
// docs/DEPLOYMENT.md for that known limitation.
export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const body = await req.json();
    const name = String(body.name ?? "").trim();
    if (!name) throw new ValidationError("Please fix the highlighted fields.", { name: "Name cannot be empty." });

    const phone = body.phone !== undefined ? String(body.phone).trim() || null : undefined;
    const designation = body.designation !== undefined ? String(body.designation).trim() || null : undefined;

    const [updated] = await db
      .update(users)
      .set({
        name,
        ...(phone !== undefined ? { phone } : {}),
        ...(designation !== undefined ? { designation } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning({
        name: users.name,
        phone: users.phone,
        designation: users.designation,
        avatarUrl: users.avatarUrl,
      });

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "user.profile.update",
      entityType: "User",
      entityId: user.id,
    });

    return NextResponse.json(updated);
  } catch (err) {
    return errorResponse(err);
  }
}
