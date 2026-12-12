import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customFieldDefinitions } from "@/db/schema";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { hasFeature } from "@/lib/subscription";
import {
  listFieldDefs,
  slugifyKey,
  MAX_FIELDS_PER_ENTITY,
  MAX_SELECT_OPTIONS,
  type CustomFieldEntity,
  type CustomFieldType,
} from "@/lib/custom-fields";

const ENTITIES: CustomFieldEntity[] = ["CUSTOMER", "INVOICE"];
const TYPES: CustomFieldType[] = ["TEXT", "NUMBER", "DATE", "SELECT", "BOOLEAN"];

function parseEntity(raw: string | null): CustomFieldEntity {
  if (!raw || !ENTITIES.includes(raw as CustomFieldEntity)) {
    throw new ValidationError("entity must be CUSTOMER or INVOICE.");
  }
  return raw as CustomFieldEntity;
}

// Reading definitions is not gated: every form and list needs to know which
// fields exist, and an org that drops off Growth must still see the data it
// already captured rather than having it vanish from the screen. Creating
// and changing them is where the plan is enforced.
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const entityParam = req.nextUrl.searchParams.get("entity");
    const includeArchived = req.nextUrl.searchParams.get("includeArchived") === "1";

    const entities = entityParam ? [parseEntity(entityParam)] : ENTITIES;
    const result: Record<string, unknown> = {};
    for (const e of entities) {
      result[e] = await listFieldDefs(user.organizationId, e, { includeArchived });
    }

    return NextResponse.json({
      fields: entityParam ? result[entities[0]] : result,
      canManage: await hasFeature(user.organizationId, "CUSTOM_FIELDS"),
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);

    if (!(await hasFeature(user.organizationId, "CUSTOM_FIELDS"))) {
      throw new ValidationError("Custom fields are available on the Growth plan and above.");
    }

    const body = await req.json();
    const entity = parseEntity(body.entity);

    const label = String(body.label ?? "").trim();
    if (!label) throw new ValidationError("Give the field a name.", { label: "Required" });
    if (label.length > 60) throw new ValidationError("Field name is too long.", { label: "60 characters max" });

    const type = String(body.type ?? "TEXT") as CustomFieldType;
    if (!TYPES.includes(type)) throw new ValidationError("Unknown field type.", { type: "Pick a type" });

    let options: string[] = [];
    if (type === "SELECT") {
      options = (Array.isArray(body.options) ? body.options : [])
        .map((o: unknown) => String(o).trim())
        .filter(Boolean);
      // Case-insensitive dedupe: two options differing only in case would be
      // indistinguishable in a dropdown and would split filter results.
      const seen = new Set<string>();
      options = options.filter((o) => {
        const k = o.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      if (options.length < 1) {
        throw new ValidationError("A dropdown needs at least one option.", { options: "Add an option" });
      }
      if (options.length > MAX_SELECT_OPTIONS) {
        throw new ValidationError(`A dropdown can have at most ${MAX_SELECT_OPTIONS} options.`, {
          options: `${MAX_SELECT_OPTIONS} max`,
        });
      }
    }

    const existing = await listFieldDefs(user.organizationId, entity, { includeArchived: true });
    const active = existing.filter((f) => f.key);
    if (active.length >= MAX_FIELDS_PER_ENTITY) {
      throw new ValidationError(
        `You already have ${MAX_FIELDS_PER_ENTITY} fields on ${entity === "CUSTOMER" ? "customers" : "invoices"}. Archive one before adding another.`
      );
    }

    // Keys are permanent, so make a unique one now rather than letting a
    // second "Region" collide with the first — including with an archived
    // field, whose stored values would otherwise be picked up by the new one.
    const base = slugifyKey(label) || "field";
    const taken = new Set(existing.map((f) => f.key));
    let key = base;
    let n = 2;
    while (taken.has(key)) key = `${base}_${n++}`;

    const [created] = await db
      .insert(customFieldDefinitions)
      .values({
        organizationId: user.organizationId,
        entity,
        key,
        label,
        type,
        options: type === "SELECT" ? JSON.stringify(options) : null,
        helpText: body.helpText ? String(body.helpText).trim().slice(0, 200) : null,
        required: Boolean(body.required),
        sortOrder: existing.length,
      })
      .returning();

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "CUSTOM_FIELD_CREATED",
      entityType: "custom_field",
      entityId: created.id,
      detail: `${entity} field "${label}" (${type})`,
    });

    return NextResponse.json({ id: created.id, key: created.key, label: created.label }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
