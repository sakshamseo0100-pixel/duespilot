import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";
import { requireFeature } from "@/lib/subscription";
import { getCashFlowForecast } from "@/lib/forecast";

// Expected-collection / cash-flow forecast — part of Advanced Analytics
// (Growth+), same gate as the Reports page's risk & concentration section.
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    await requireFeature(user.organizationId, "ADVANCED_ANALYTICS");

    const forecast = await getCashFlowForecast(user.organizationId);
    return NextResponse.json(forecast);
  } catch (err) {
    return errorResponse(err);
  }
}
