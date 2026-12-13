import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { dismissTip } from "@/lib/onboarding";

// Permanently dismisses one small contextual feature tip (see
// src/components/dashboard/onboarding/FeatureTip.tsx) for the signed-in
// user, so it never shows again — on this device or any other, since this
// is stored server-side rather than in localStorage.
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const body = await req.json();
    const tip = String(body.tip ?? "").trim();
    if (!tip) throw new ValidationError("tip is required.");

    const dismissedTips = await dismissTip(user.id, user.organizationId, tip);
    return NextResponse.json({ dismissedTips });
  } catch (err) {
    return errorResponse(err);
  }
}
