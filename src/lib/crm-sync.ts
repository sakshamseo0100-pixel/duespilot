// Turning one normalized contact/lead record from a connected CRM into a
// customer here — the one piece of logic both the HubSpot and Zoho OAuth
// sync routes share. Deliberately mirrors the matching rules in
// src/app/api/inbound/[token]/route.ts (same "their ID first, then business
// name" de-duplication) so a CRM synced this way and one pushed in via a
// webhook behave identically from the owner's point of view.

import { db } from "@/db";
import { customers } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { assertWithinLimit, LimitExceededError } from "@/lib/subscription";
import { emitEvent } from "@/lib/webhooks";

export type NormalizedContact = {
  externalId: string; // the CRM's own id for this record — always present for a synced contact
  businessName: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  city?: string;
};

export type SyncOutcome = { created: number; skipped: number; limited: boolean; errors: string[] };

export async function syncContactsAsCustomers(
  organizationId: string,
  contacts: NormalizedContact[],
  source: "hubspot" | "zoho"
): Promise<SyncOutcome> {
  const outcome: SyncOutcome = { created: 0, skipped: 0, limited: false, errors: [] };

  for (const contact of contacts) {
    const businessName = contact.businessName.trim();
    if (!businessName) {
      outcome.skipped++;
      continue;
    }

    const existing = await db
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(
          eq(customers.organizationId, organizationId),
          contact.externalId ? eq(customers.code, contact.externalId) : eq(customers.businessName, businessName)
        )
      )
      .limit(1);

    if (existing.length) {
      outcome.skipped++;
      continue;
    }

    try {
      await assertWithinLimit(organizationId, "customers");
    } catch (err) {
      if (err instanceof LimitExceededError) {
        outcome.limited = true;
        break; // every further contact would hit the same ceiling
      }
      throw err;
    }

    const [created] = await db
      .insert(customers)
      .values({
        organizationId,
        code: contact.externalId || `${source.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`,
        businessName,
        contactPerson: contact.contactPerson ?? "",
        phone: contact.phone ?? "",
        email: contact.email ?? null,
        city: contact.city ?? null,
        paymentTermsDays: 30,
      })
      .returning({ id: customers.id, code: customers.code, businessName: customers.businessName });

    outcome.created++;
    await emitEvent(organizationId, "customer.created", {
      id: created.id,
      code: created.code,
      businessName: created.businessName,
      source: `oauth:${source}`,
    });
  }

  return outcome;
}
