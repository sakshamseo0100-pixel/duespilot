import { NextResponse } from "next/server";
import { getRealAdminUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";
import { requireSuperAdmin, reactivateOrganization } from "@/lib/admin";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getRealAdminUser();
    requireSuperAdmin(user);
    const { id } = await params;
    await reactivateOrganization({ organizationId: id, adminUserId: user.id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
