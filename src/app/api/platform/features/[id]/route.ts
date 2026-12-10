import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { productFeatures } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getCurrentUser, AuthError } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";

const STATUSES = ["IMPLEMENTED", "NEEDS_IMPROVEMENT", "PLANNED", "IN_DEVELOPMENT", "BLOCKED"];
const PRIORITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    if (!user.isPlatformAdmin) throw new AuthError("Platform admin access required.", 403);

    const { id } = await params;
    const body = await req.json();

    const updates: Partial<typeof productFeatures.$inferInsert> = { updatedAt: new Date() };

    if (body.status !== undefined) {
      if (!STATUSES.includes(body.status)) throw new ValidationError("Invalid status.");
      updates.status = body.status;
    }
    if (body.priority !== undefined) {
      if (!PRIORITIES.includes(body.priority)) throw new ValidationError("Invalid priority.");
      updates.priority = body.priority;
    }
    if (body.featureName !== undefined) updates.featureName = String(body.featureName);
    if (body.category !== undefined) updates.category = String(body.category);
    if (body.description !== undefined) updates.description = body.description ? String(body.description) : null;
    if (body.businessImpact !== undefined) updates.businessImpact = body.businessImpact ? String(body.businessImpact) : null;
    if (body.implementationNotes !== undefined) updates.implementationNotes = body.implementationNotes ? String(body.implementationNotes) : null;

    const [updated] = await db
      .update(productFeatures)
      .set(updates)
      .where(eq(productFeatures.id, id))
      .returning();

    if (!updated) return NextResponse.json({ error: "Feature not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    if (!user.isPlatformAdmin) throw new AuthError("Platform admin access required.", 403);

    const { id } = await params;
    await db.delete(productFeatures).where(eq(productFeatures.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
