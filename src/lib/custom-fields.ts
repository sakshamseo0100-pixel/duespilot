// Custom fields: the database side. Pure rules, types and validators live
// in custom-fields-shared.ts so client components can import them too; this
// file re-exports them so server callers have a single import.

import { db } from "@/db";
import { customFieldDefinitions, customFieldValues } from "@/db/schema";
import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  checkValue,
  parseOptions,
  type CustomFieldDef,
  type CustomFieldEntity,
  type CustomFieldType,
} from "@/lib/custom-fields-shared";

export * from "@/lib/custom-fields-shared";

// ---------------------------------------------------------------------------
// Reading and writing
// ---------------------------------------------------------------------------

export async function listFieldDefs(
  organizationId: string,
  entity: CustomFieldEntity,
  opts: { includeArchived?: boolean } = {}
): Promise<CustomFieldDef[]> {
  const where = opts.includeArchived
    ? and(eq(customFieldDefinitions.organizationId, organizationId), eq(customFieldDefinitions.entity, entity))
    : and(
        eq(customFieldDefinitions.organizationId, organizationId),
        eq(customFieldDefinitions.entity, entity),
        isNull(customFieldDefinitions.archivedAt)
      );

  const rows = await db.select().from(customFieldDefinitions).where(where);
  return rows
    .map((r) => ({
      id: r.id,
      entity: r.entity as CustomFieldEntity,
      key: r.key,
      label: r.label,
      type: r.type as CustomFieldType,
      options: parseOptions(r.options),
      helpText: r.helpText,
      required: r.required,
      sortOrder: r.sortOrder,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
}

/** recordId -> { fieldKey: value }. One query for a whole page of records. */
export async function loadValuesFor(
  organizationId: string,
  recordIds: string[],
  defs: CustomFieldDef[]
): Promise<Map<string, Record<string, string | null>>> {
  const out = new Map<string, Record<string, string | null>>();
  if (!recordIds.length || !defs.length) return out;

  const byId = new Map(defs.map((d) => [d.id, d]));
  const rows = await db
    .select()
    .from(customFieldValues)
    .where(
      and(
        eq(customFieldValues.organizationId, organizationId),
        inArray(customFieldValues.recordId, recordIds)
      )
    );

  for (const r of rows) {
    const def = byId.get(r.fieldId);
    if (!def) continue; // a field from the other entity, or archived
    const bucket = out.get(r.recordId) ?? {};
    bucket[def.key] = r.value;
    out.set(r.recordId, bucket);
  }
  return out;
}

export type SaveResult = { ok: true } | { ok: false; errors: Record<string, string> };

/**
 * Write the custom field values supplied for one record.
 *
 * Only keys present in `incoming` are touched, so a caller that knows about
 * three fields cannot wipe a fourth it has never heard of — which is what
 * would otherwise happen every time a new field is added while an old form
 * is still open. All values are validated before any is written, so a row
 * never ends up half-saved.
 */
export async function saveValues(
  organizationId: string,
  recordId: string,
  defs: CustomFieldDef[],
  incoming: Record<string, unknown>
): Promise<SaveResult> {
  if (!defs.length) return { ok: true };

  const errors: Record<string, string> = {};
  const toWrite: { fieldId: string; value: string | null }[] = [];

  for (const def of defs) {
    const present = Object.prototype.hasOwnProperty.call(incoming, def.key);
    if (!present) {
      // A required field still has to be filled when the record is new and
      // nothing was sent for it; that check belongs to the caller, which
      // knows whether this is a create or an edit.
      continue;
    }
    const check = checkValue(def, incoming[def.key]);
    if (!check.ok) errors[def.key] = check.error;
    else toWrite.push({ fieldId: def.id, value: check.value });
  }

  if (Object.keys(errors).length) return { ok: false, errors };

  for (const w of toWrite) {
    if (w.value === null) {
      await db
        .delete(customFieldValues)
        .where(and(eq(customFieldValues.fieldId, w.fieldId), eq(customFieldValues.recordId, recordId)));
      continue;
    }
    await db
      .insert(customFieldValues)
      .values({ organizationId, fieldId: w.fieldId, recordId, value: w.value })
      .onConflictDoUpdate({
        target: [customFieldValues.fieldId, customFieldValues.recordId],
        set: { value: w.value, updatedAt: new Date() },
      });
  }

  return { ok: true };
}

/** Values are keyed by record id, so deleting a record must clear them. */
export async function deleteValuesForRecord(organizationId: string, recordId: string): Promise<void> {
  await db
    .delete(customFieldValues)
    .where(and(eq(customFieldValues.organizationId, organizationId), eq(customFieldValues.recordId, recordId)));
}
