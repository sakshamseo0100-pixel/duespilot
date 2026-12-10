import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, getRealAdminUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { requireAnyAdmin, requireSuperAdmin, endSupportSession } from "@/lib/admin";

// Two ways in: the banner's "End support access" button posts no body — end
// whichever support session the caller's own cookie currently resolves to.
// The Support Sessions oversight page (SUPER_ADMIN only) can instead pass a
// specific sessionId to end someone else's session early.
export async function POST(req: NextRequest) {
  try {
    const real = await getRealAdminUser();
    requireAnyAdmin(real);

    let body: { sessionId?: string } = {};
    try {
      body = await req.json();
    } catch {
      // empty body is fine — the self-end path below doesn't need one
    }

    if (body.sessionId) {
      requireSuperAdmin(real);
      await endSupportSession({ sessionId: body.sessionId, adminUserId: real.id, force: true });
      return NextResponse.json({ ok: true });
    }

    const swapped = await getCurrentUser();
    if (!swapped?.supportSession) {
      throw new ValidationError("No active support session to end.");
    }
    await endSupportSession({ sessionId: swapped.supportSession.id, adminUserId: real.id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
