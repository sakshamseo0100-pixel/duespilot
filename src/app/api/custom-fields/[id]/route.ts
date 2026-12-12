import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customFieldDefinitions, customFieldValues } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { hasFeature } from "@/lib/subscription";
import { parseOptions, MAX_SELECT_OPTIONS } from "@/lib/custom-fields";

async function loadOwned(organizationId: string, id: string) {
  const [row] = await db
    .select()
    .from(customFieldDefinitions)
    .where(and(eq(customFieldDefinitions.id, id), eq(customFieldDefinitions.organizationId, organizationId)))
    .limit(1);
  if (!row) throw new ValidationError("That field does not exist.");
  return row;
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    if (!(await hasFeature(user.organizationId, "CUSTOM_FIELDS"))) {
      throw new ValidationError("Custom fields are available on the Growth plan and above.");
    }

    const { id } = await ctx.params;
    const field = await loadOwned(user.organizationId, id);
    const body = await req.json();
    const update: Partial<typeof customFieldDefinitions.$inferInsert> = {};

    if (body.label !== undefined) {
      const label = String(body.label).trim();
      if (!label) throw new ValidationError("Give the field a name.", { label: "Required" });
      update.label = label.slice(0, 60);
    }
    if (body.helpText !== undefined) {
      update.helpText = body.helpText ? String(body.helpText).trim().slice(0, 200) : null;
    }
    if (body.required !== undefined) update.required = Boolean(body.required);
    if (body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))) {
      update.sortOrder = Math.round(Number(body.sortOrder));
    }

    // The type is fixed after creation. Changing it would reinterpret every
    // value already stored — "yes" as a number, "12/01" as a dropdown option
    // that does not exist — and there is no safe answer for what to do with
    // the rows that no longer fit. Archive the field and make a new one.
    if (body.type !== undefined && body.type !== field.type) {
      throw new ValidationError(
        "A field's type cannot be changed once it holds data. Archive this field and create a new one instead.",
        { type: "Cannot be changed" }
      );
    }

    if (body.options !== undefined) {
      if (field.type !== "SELECT") {
        throw new ValidationError("Only a dropdown field has options.");
      }
      const next: string[] = (Array.isArray(body.options) ? body.options : [])
        .map((o: unknown) => String(o).trim())
        .filter(Boolean);
      const seen = new Set<string>();
      const deduped = next.filter((o) => {
        const k = o.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      if (!deduped.length) throw new ValidationError("A dropdown needs at least one option.", { options: "Add an option" });
      if (deduped.length > MAX_SELECT_OPTIONS) {
        throw new ValidationError(`A dropdown can have at most ${MAX_SELECT_OPTIONS} options.`, { options: `${MAX_SELECT_OPTIONS} max` });
      }

      // Removing an option that records are already using would leave those
      // records holding a value the field no longer admits — invisible in a
      // dropdown and unfilterable. Say which, and how many, rather than
      // silently stranding them.
      const removed = parseOptions(field.options).filter(
        (o) => !deduped.some((d) => d.toLowerCase() === o.toLowerCase())
      );
      if (removed.length) {
        const inUse = await db
          .select({ value: customFieldValues.value, n: sql<number>`count(*)` })
          .from(customFieldValues)
          .where(eq(customFieldValues.fieldId, field.id))
          .groupBy(customFieldValues.value);
        const blocked = inUse.filter((r) => r.value && removed.some((o) => o.toLowerCase() === r.value!.toLowerCase()));
        if (blocked.length) {
          const detail = blocked.map((b) => `${b.value} (${b.n})`).join(", ");
          throw new ValidationError(
            `Cannot remove options that records still use: ${detail}. Change those records first, or add a replacement option and move them over.`,
            { options: "In use" }
          );
        }
      }

      update.options = JSON.stringify(deduped);
    }

    if (body.archived !== undefined) {
      update.archivedAt = body.archived ? new Date() : null;
    }

    if (!Object.keys(update).length) throw new ValidationError("Nothing to update.");
    update.updatedAt = new Date();

    const [saved] = await db
      .update(customFieldDefinitions)
      .set(update)
      .where(eq(customFieldDefinitions.id, field.id))
      .returning();

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: body.archived !== undefined ? (body.archived ? "CUSTOM_FIELD_ARCHIVED" : "CUSTOM_FIELD_RESTORED") : "CUSTOM_FIELD_UPDATED",
      entityType: "custom_field",
      entityId: field.id,
      detail: `${field.entity} field "${saved.label}"`,
    });

    return NextResponse.json({ id: saved.id, label: saved.label, archivedAt: saved.archivedAt });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    if (!(await hasFeature(user.organizationId, "CUSTOM_FIELDS"))) {
      throw new ValidationError("Custom fields are available on the Growth plan and above.");
    }

    const { id } = await ctx.params;
    const field = await loadOwned(user.organizationId, id);

    const [{ n }] = await db
      .select({ n: sql<number>`count(*)` })
      .from(customFieldValues)
      .where(eq(customFieldValues.fieldId, field.id));

    // Deleting a field takes its data with it, so a field that is carrying
    // information has to be archived instead. Archiving hides it from forms
    // and keeps every value readable.
    if (Number(n) > 0) {
      throw new ValidationError(
        `"${field.label}" holds data on ${n} record${Number(n) === 1 ? "" : "s"}. Archive it instead — that hides it from forms and keeps the data.`
      );
    }

    await db.delete(customFieldDefinitions).where(eq(customFieldDefinitions.id, field.id));

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "CUSTOM_FIELD_DELETED",
      entityType: "custom_field",
      entityId: field.id,
      detail: `${field.entity} field "${field.label}" (was empty)`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
