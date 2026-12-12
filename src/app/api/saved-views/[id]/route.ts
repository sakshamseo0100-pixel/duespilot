import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { savedViews } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { CAN_MANAGE_TEAM } from "@/lib/auth";

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const { id } = await ctx.params;

    const [view] = await db
      .select()
      .from(savedViews)
      .where(and(eq(savedViews.id, id), eq(savedViews.organizationId, user.organizationId)))
      .limit(1);
    if (!view) throw new ValidationError("That view no longer exists.");

    // Your own views are yours to delete. A shared one belongs to the whole
    // organization, so removing it takes it off everyone's screen — that
    // stays with the people who manage the account.
    const isMine = view.userId === user.id;
    const canDeleteShared = view.userId === null && CAN_MANAGE_TEAM.includes(user.role);
    if (!isMine && !canDeleteShared) {
      throw new ValidationError("That view is shared with the team — only an owner or admin can delete it.");
    }

    await db.delete(savedViews).where(eq(savedViews.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
