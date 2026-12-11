import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { markRead } from "@/lib/notifications";

// Mark one or more specific notifications read (e.g. the single item the
// user just clicked), as opposed to /api/notifications's POST which marks
// everything.
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const body = await req.json();
    const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
    if (ids.length === 0) throw new ValidationError("ids is required.");

    await markRead(user.id, ids);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
