import { NextRequest, NextResponse } from "next/server";
import { getRealAdminUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { requireSuperAdmin, requireAnyAdmin, listPlatformAdmins, addPlatformAdmin } from "@/lib/admin";

export async function GET() {
  try {
    const user = await getRealAdminUser();
    requireAnyAdmin(user);
    const admins = await listPlatformAdmins();
    return NextResponse.json({ admins });
  } catch (err) {
    return errorResponse(err);
  }
}

// Adding an admin is never public and never self-service — only an
// existing SUPER_ADMIN can promote an existing user (who must already have
// a regular account) to SUPPORT_AGENT or another SUPER_ADMIN. There is no
// way to create the very first Super Admin from the UI at all; see
// scripts/provision-super-admin.ts for that one-time, server-side step.
export async function POST(req: NextRequest) {
  try {
    const user = await getRealAdminUser();
    requireSuperAdmin(user);
    const body = await req.json();

    const email = String(body.email ?? "").trim().toLowerCase();
    const role = body.role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "SUPPORT_AGENT";
    if (!email) throw new ValidationError("Email is required.", { email: "Required." });

    await addPlatformAdmin({ email, role, grantedByUserId: user.id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
