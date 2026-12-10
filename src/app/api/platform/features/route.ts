import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { productFeatures } from "@/db/schema";
import { asc } from "drizzle-orm";
import { getCurrentUser, AuthError } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";

const STATUSES = ["IMPLEMENTED", "NEEDS_IMPROVEMENT", "PLANNED", "IN_DEVELOPMENT", "BLOCKED"];
const PRIORITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

// Internal product roadmap / A-Z gap-analysis tracker. Platform-admin only —
// this is for DuesPilot's own team, not visible to any customer org.
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    if (!user.isPlatformAdmin) throw new AuthError("Platform admin access required.", 403);

    const rows = await db
      .select()
      .from(productFeatures)
      .orderBy(asc(productFeatures.category), asc(productFeatures.featureName));

    return NextResponse.json({ features: rows });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    if (!user.isPlatformAdmin) throw new AuthError("Platform admin access required.", 403);

    const body = await req.json();
    const featureName = String(body.featureName ?? "").trim();
    const category = String(body.category ?? "").trim();
    if (!featureName || !category) {
      throw new ValidationError("featureName and category are required.");
    }
    const status = STATUSES.includes(body.status) ? body.status : "PLANNED";
    const priority = PRIORITIES.includes(body.priority) ? body.priority : "MEDIUM";

    const [created] = await db
      .insert(productFeatures)
      .values({
        featureName,
        category,
        description: body.description ? String(body.description) : null,
        status,
        priority,
        businessImpact: body.businessImpact ? String(body.businessImpact) : null,
        implementationNotes: body.implementationNotes ? String(body.implementationNotes) : null,
      })
      .returning();

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
