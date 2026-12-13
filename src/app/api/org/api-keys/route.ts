import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { apiKeys, users } from "@/db/schema";
import { and, eq, isNull, desc } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { generateApiKey } from "@/lib/api-auth";
import { requireFeature } from "@/lib/subscription";

const MAX_KEYS = 10;

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    await requireFeature(user.organizationId, "DEVELOPER_API");

    const rows = await db
      .select({
        id: apiKeys.id,
        name: apiKeys.name,
        keyPrefix: apiKeys.keyPrefix,
        scope: apiKeys.scope,
        lastUsedAt: apiKeys.lastUsedAt,
        revokedAt: apiKeys.revokedAt,
        createdAt: apiKeys.createdAt,
        createdBy: users.name,
      })
      .from(apiKeys)
      .leftJoin(users, eq(apiKeys.createdByUserId, users.id))
      .where(eq(apiKeys.organizationId, user.organizationId))
      .orderBy(desc(apiKeys.createdAt));

    return NextResponse.json(rows);
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    await requireFeature(user.organizationId, "DEVELOPER_API");

    const body = await req.json();
    const name = String(body.name ?? "").trim();
    if (!name) throw new ValidationError("Give the key a name so you know what it is for.", { name: "Required" });

    const scope = body.scope === "READ_WRITE" ? "READ_WRITE" : "READ";

    const active = await db
      .select({ id: apiKeys.id })
      .from(apiKeys)
      .where(and(eq(apiKeys.organizationId, user.organizationId), isNull(apiKeys.revokedAt)));
    if (active.length >= MAX_KEYS) {
      throw new ValidationError(`You already have ${MAX_KEYS} active keys. Revoke one before creating another.`);
    }

    const { key, hash, prefix } = generateApiKey();

    const [created] = await db
      .insert(apiKeys)
      .values({
        organizationId: user.organizationId,
        name: name.slice(0, 60),
        keyHash: hash,
        keyPrefix: prefix,
        scope,
        createdByUserId: user.id,
      })
      .returning({ id: apiKeys.id });

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "API_KEY_CREATED",
      entityType: "api_key",
      entityId: created.id,
      detail: `${name} (${scope})`,
    });

    // The only time the plaintext exists outside the caller's machine. It is
    // not stored, so it cannot be shown again.
    return NextResponse.json({ id: created.id, name, scope, key }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
