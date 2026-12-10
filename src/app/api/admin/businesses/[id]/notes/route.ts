import { NextRequest, NextResponse } from "next/server";
import { getRealAdminUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { requireAnyAdmin, adminAudit } from "@/lib/admin";

// Internal admin notes are just a special admin_audit_logs action — they
// already belong in the same per-organization activity timeline, and
// reusing it avoids a redundant notes table. Both admin roles can leave a
// note (it's not a sensitive mutation), only SUPER_ADMIN can act on the
// account itself.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getRealAdminUser();
    requireAnyAdmin(user);
    const { id } = await params;
    const body = await req.json();
    const note = String(body.note ?? "").trim();
    if (!note) throw new ValidationError("Note cannot be empty.", { note: "Required." });

    await adminAudit({
      adminUserId: user.id,
      targetOrganizationId: id,
      action: "ADMIN_NOTE",
      detail: note,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
