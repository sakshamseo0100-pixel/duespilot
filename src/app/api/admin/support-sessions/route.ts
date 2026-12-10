import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { supportAccessSessions, users, organizations } from "@/db/schema";
import { getRealAdminUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { requireAnyAdmin, startSupportSession } from "@/lib/admin";

// Start a support session. Both admin roles may start one — running
// support sessions is the whole job of a SUPPORT_AGENT — but it never
// touches the customer's password and never creates a user row; see
// getCurrentUser()'s support-session swap in src/lib/auth.ts.
export async function POST(req: NextRequest) {
  try {
    const user = await getRealAdminUser();
    requireAnyAdmin(user);
    const body = await req.json();

    const organizationId = String(body.organizationId ?? "");
    const reason = String(body.reason ?? "").trim();
    if (!organizationId) throw new ValidationError("organizationId is required.");
    if (!reason) throw new ValidationError("A reason is required to start support access.", { reason: "Required." });

    const minutes = Math.min(Math.max(Number(body.durationMinutes ?? 30), 5), 60);
    const { id, expiresAt } = await startSupportSession({
      adminUserId: user.id,
      organizationId,
      reason,
      durationMs: minutes * 60 * 1000,
    });

    return NextResponse.json({ id, expiresAt });
  } catch (err) {
    return errorResponse(err);
  }
}

// Oversight list for the Support Sessions page — every session, active and
// past, newest first.
export async function GET() {
  try {
    const user = await getRealAdminUser();
    requireAnyAdmin(user);

    const rows = await db
      .select({
        id: supportAccessSessions.id,
        organizationId: supportAccessSessions.organizationId,
        organizationName: organizations.name,
        adminUserId: supportAccessSessions.adminUserId,
        adminName: users.name,
        reason: supportAccessSessions.reason,
        startedAt: supportAccessSessions.startedAt,
        expiresAt: supportAccessSessions.expiresAt,
        endedAt: supportAccessSessions.endedAt,
      })
      .from(supportAccessSessions)
      .innerJoin(organizations, eq(supportAccessSessions.organizationId, organizations.id))
      .innerJoin(users, eq(supportAccessSessions.adminUserId, users.id))
      .orderBy(desc(supportAccessSessions.startedAt))
      .limit(100);

    return NextResponse.json({
      sessions: rows.map((r) => ({
        ...r,
        active: !r.endedAt && r.expiresAt.getTime() > Date.now(),
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
