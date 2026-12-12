import { NextRequest, NextResponse } from "next/server";
import { loadPortalStatement } from "@/lib/portal";

// Public: no session. The token *is* the credential — see src/lib/portal.ts.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const statement = await loadPortalStatement(token);
  if (!statement) return NextResponse.json({ error: "This link is invalid or has expired." }, { status: 404 });
  return NextResponse.json(statement, { headers: { "Cache-Control": "no-store" } });
}
