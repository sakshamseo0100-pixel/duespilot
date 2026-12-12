import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { emailConfigured } from "@/lib/email";
import { whatsappConfigured } from "@/lib/whatsapp";

// Reports real connection status for app-wide integrations (these are set
// via environment variables, not per-organization), so the Settings page
// never shows a stale "Not connected" for something that actually works.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  return NextResponse.json({
    email: emailConfigured(),
    // Must match the names src/lib/whatsapp.ts actually reads, or Settings
    // reports "Not connected" for a WhatsApp setup that works.
    whatsapp: whatsappConfigured(),
    fileStorage: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    analytics: Boolean(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID),
  });
}
