import { NextRequest, NextResponse } from "next/server";
import { getRealAdminUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { requireSuperAdmin, suspendOrganization } from "@/lib/admin";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getRealAdminUser();
    requireSuperAdmin(user);
    const { id } = await params;

    const body = await req.json();
    const reason = String(body.reason ?? "").trim();
    if (!reason) throw new ValidationError("A reason is required to suspend an account.", { reason: "Required." });

    await suspendOrganization({ organizationId: id, reason, adminUserId: user.id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
