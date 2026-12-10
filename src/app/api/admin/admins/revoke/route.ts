import { NextRequest, NextResponse } from "next/server";
import { getRealAdminUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { requireSuperAdmin, revokePlatformAdmin } from "@/lib/admin";

export async function POST(req: NextRequest) {
  try {
    const user = await getRealAdminUser();
    requireSuperAdmin(user);
    const body = await req.json();
    const userId = String(body.userId ?? "");
    if (!userId) throw new ValidationError("userId is required.");
    await revokePlatformAdmin({ userId, revokedByUserId: user.id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
