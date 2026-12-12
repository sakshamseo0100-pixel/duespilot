import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { savedViews } from "@/db/schema";
import { and, eq, or, isNull } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { hasFeature } from "@/lib/subscription";

type Entity = "CUSTOMER" | "INVOICE";
const ENTITIES: Entity[] = ["CUSTOMER", "INVOICE"];

const MAX_VIEWS_PER_USER = 30;

function parseEntity(raw: string | null): Entity {
  if (!raw || !ENTITIES.includes(raw as Entity)) throw new ValidationError("entity must be CUSTOMER or INVOICE.");
  return raw as Entity;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const entity = parseEntity(req.nextUrl.searchParams.get("entity"));

    // Your own views plus the ones shared with the whole organization.
    const rows = await db
      .select()
      .from(savedViews)
      .where(
        and(
          eq(savedViews.organizationId, user.organizationId),
          eq(savedViews.entity, entity),
          or(isNull(savedViews.userId), eq(savedViews.userId, user.id))
        )
      );

    return NextResponse.json(
      rows
        .map((r) => ({
          id: r.id,
          name: r.name,
          shared: r.userId === null,
          mine: r.userId === user.id,
          filters: safeParse(r.filters),
          sortKey: r.sortKey,
          sortDir: r.sortDir,
        }))
        .sort((a, b) => a.name.localeCompare(b.name))
    );
  } catch (err) {
    return errorResponse(err);
  }
}

function safeParse(raw: string): unknown[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    if (!(await hasFeature(user.organizationId, "CUSTOM_FIELDS"))) {
      throw new ValidationError("Saved views are available on the Growth plan and above.");
    }

    const body = await req.json();
    const entity = parseEntity(body.entity);
    const name = String(body.name ?? "").trim();
    if (!name) throw new ValidationError("Give the view a name.", { name: "Required" });
    if (name.length > 60) throw new ValidationError("That name is too long.", { name: "60 characters max" });

    const filters = Array.isArray(body.filters) ? body.filters : [];
    if (filters.length > 20) throw new ValidationError("A view can hold at most 20 filters.");

    const existing = await db
      .select({ id: savedViews.id, name: savedViews.name, userId: savedViews.userId })
      .from(savedViews)
      .where(and(eq(savedViews.organizationId, user.organizationId), eq(savedViews.entity, entity)));

    const mine = existing.filter((v) => v.userId === user.id);
    if (mine.length >= MAX_VIEWS_PER_USER) {
      throw new ValidationError(`You already have ${MAX_VIEWS_PER_USER} saved views here. Delete one first.`);
    }

    // Saving the same name again replaces that view rather than quietly
    // creating a second one with an identical label in the dropdown.
    const shared = Boolean(body.shared);
    const ownerId = shared ? null : user.id;
    const clash = existing.find(
      (v) => v.name.toLowerCase() === name.toLowerCase() && v.userId === ownerId
    );

    if (clash) {
      const [updated] = await db
        .update(savedViews)
        .set({
          filters: JSON.stringify(filters),
          sortKey: body.sortKey ? String(body.sortKey) : null,
          sortDir: body.sortDir ? String(body.sortDir) : null,
          updatedAt: new Date(),
        })
        .where(eq(savedViews.id, clash.id))
        .returning();
      return NextResponse.json({ id: updated.id, name: updated.name, replaced: true });
    }

    const [created] = await db
      .insert(savedViews)
      .values({
        organizationId: user.organizationId,
        userId: ownerId,
        entity,
        name,
        filters: JSON.stringify(filters),
        sortKey: body.sortKey ? String(body.sortKey) : null,
        sortDir: body.sortDir ? String(body.sortDir) : null,
      })
      .returning();

    return NextResponse.json({ id: created.id, name: created.name }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
