import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { demoRequests } from "@/db/schema";
import { eq } from "drizzle-orm";
import { desc } from "drizzle-orm";
import { getCurrentUser, AuthError } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";

const VALID_STATUSES = ["NEW", "CONTACTED", "CONVERTED", "DISMISSED"];

// "Request a demo" / contact-form leads, restricted to DuesPilot's own team.
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    if (!user.isPlatformAdmin) {
      throw new AuthError("Platform admin access required.", 403);
    }

    const rows = await db.select().from(demoRequests).orderBy(desc(demoRequests.createdAt));
    return NextResponse.json({ leads: rows });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    if (!user.isPlatformAdmin) {
      throw new AuthError("Platform admin access required.", 403);
    }

    const body = await req.json();
    const id = String(body.id ?? "");
    const status = String(body.status ?? "");
    if (!id || !VALID_STATUSES.includes(status)) {
      throw new ValidationError("A valid lead id and status are required.");
    }

    const [updated] = await db
      .update(demoRequests)
      .set({ status })
      .where(eq(demoRequests.id, id))
      .returning();

    if (!updated) return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (err) {
    return errorResponse(err);
  }
}
