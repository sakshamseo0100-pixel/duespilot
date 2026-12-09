import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { emailConfigured } from "@/lib/email";

// Reports real connection status for app-wide integrations (these are set
// via environment variables, not per-organization), so the Settings page
// never shows a stale "Not connected" for something that actually works.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  return NextResponse.json({
    email: emailConfigured(),
    whatsapp: Boolean(process.env.WHATSAPP_BUSINESS_TOKEN && process.env.WHATSAPP_PHONE_ID),
    fileStorage: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    analytics: Boolean(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID),
  });
}
