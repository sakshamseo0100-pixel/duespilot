import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_WRITE } from "@/lib/auth";
import { errorResponse, audit } from "@/lib/api-helpers";
import { listFieldDefs, saveValues } from "@/lib/custom-fields";
import { getOrgSubscription } from "@/lib/subscription";

// Importing customers from a spreadsheet.
//
// Every CRM and accounting package can export a contact list, so this is the
// route that needs no plan upgrade, no webhook and no developer — which for
// most people is the only one they will ever use.
//
// A row that cannot be imported is reported with its reason rather than
// dropped. Someone importing 400 customers needs to know which 3 failed and
// why, not that "397 were imported".

type ImportRow = {
  rowNumber: number;
  businessName?: string;
  externalId?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  city?: string;
  billingAddress?: string;
  paymentTermsDays?: string | number;
  creditLimit?: string | number;
  notes?: string;
  customFields?: Record<string, unknown>;
};

type RowResult = {
  rowNumber: number;
  status: "imported" | "skipped";
  error?: string;
  businessName?: string;
};

function clean(v: unknown): string {
  return v === null || v === undefined ? "" : String(v).trim();
}

function toNumber(v: unknown): number | null {
  const s = clean(v).replace(/[₹,\s]/g, "").replace(/\/-$/, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_WRITE);

    const body = await req.json();
    const rows: ImportRow[] = Array.isArray(body.rows) ? body.rows : [];
    if (rows.length === 0) {
      return NextResponse.json({ error: "No rows to import." }, { status: 400 });
    }
    if (rows.length > 5000) {
      return NextResponse.json(
        { error: "Import is limited to 5,000 rows per file. Please split your file." },
        { status: 400 }
      );
    }

    // Plan headroom is counted once and tracked locally, rather than queried
    // per row — otherwise a 400-row file is 400 extra round trips.
    const sub = await getOrgSubscription(user.organizationId);
    const [{ existing }] = await db
      .select({ existing: sql<number>`count(*)` })
      .from(customers)
      .where(eq(customers.organizationId, user.organizationId));
    let customerCount = Number(existing);

    // Everything already here, so a re-run of the same file updates nothing
    // and creates nothing twice. Matched on their own id where one is given,
    // otherwise on the business name.
    const current = await db
      .select({ id: customers.id, code: customers.code, businessName: customers.businessName })
      .from(customers)
      .where(eq(customers.organizationId, user.organizationId));
    const byCode = new Map(current.map((c) => [c.code.toLowerCase(), c]));
    const byName = new Map(current.map((c) => [c.businessName.toLowerCase(), c]));

    const defs = await listFieldDefs(user.organizationId, "CUSTOMER");
    const results: RowResult[] = [];
    const seenInBatch = new Set<string>();

    for (const row of rows) {
      const rowNumber = row.rowNumber;
      const businessName = clean(row.businessName);

      if (!businessName) {
        results.push({ rowNumber, status: "skipped", error: "Business name is empty." });
        continue;
      }

      const externalId = clean(row.externalId) || null;
      const key = (externalId ?? businessName).toLowerCase();

      if (seenInBatch.has(key)) {
        results.push({ rowNumber, status: "skipped", businessName, error: "This row repeats one earlier in the same file." });
        continue;
      }

      const already = externalId ? byCode.get(externalId.toLowerCase()) : byName.get(businessName.toLowerCase());
      if (already) {
        results.push({
          rowNumber,
          status: "skipped",
          businessName,
          error: externalId
            ? `A customer with ID ${externalId} is already here.`
            : `${businessName} is already here.`,
        });
        continue;
      }

      const email = clean(row.email);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        results.push({ rowNumber, status: "skipped", businessName, error: `"${email}" is not a valid email address.` });
        continue;
      }

      if (customerCount + 1 > sub.limits.customerLimit) {
        results.push({
          rowNumber,
          status: "skipped",
          businessName,
          error: `Plan limit reached: your plan allows up to ${sub.limits.customerLimit} customers. Upgrade to import more.`,
        });
        continue;
      }

      const terms = toNumber(row.paymentTermsDays);
      const limit = toNumber(row.creditLimit);

      const [created] = await db
        .insert(customers)
        .values({
          organizationId: user.organizationId,
          code: externalId ?? `IMP-${Date.now().toString(36).toUpperCase()}-${rowNumber}`,
          businessName,
          contactPerson: clean(row.contactPerson),
          phone: clean(row.phone),
          email: email || null,
          gstin: clean(row.gstin).toUpperCase() || null,
          city: clean(row.city) || null,
          billingAddress: clean(row.billingAddress) || null,
          paymentTermsDays: terms !== null && terms >= 0 ? Math.round(terms) : 30,
          creditLimit: limit !== null && limit >= 0 ? limit : null,
          notes: clean(row.notes) || null,
        })
        .returning({ id: customers.id });

      customerCount += 1;
      seenInBatch.add(key);
      byName.set(businessName.toLowerCase(), { id: created.id, code: externalId ?? "", businessName });
      if (externalId) byCode.set(externalId.toLowerCase(), { id: created.id, code: externalId, businessName });

      // A rejected custom field value fails only its own row's extra data,
      // with the reason — the customer itself is valid and stays.
      if (defs.length && row.customFields) {
        const saved = await saveValues(user.organizationId, created.id, defs, row.customFields);
        if (!saved.ok) {
          results.push({
            rowNumber,
            status: "imported",
            businessName,
            error: `Imported, but some of your own fields were not set: ${Object.values(saved.errors).join(" ")}`,
          });
          continue;
        }
      }

      results.push({ rowNumber, status: "imported", businessName });
    }

    const imported = results.filter((r) => r.status === "imported").length;
    const skipped = results.filter((r) => r.status === "skipped").length;

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "customer.import",
      entityType: "Customer",
      detail: `Imported ${imported} customer(s), skipped ${skipped} of ${rows.length} rows`,
    });

    return NextResponse.json({ totalRows: rows.length, imported, skipped, results });
  } catch (err) {
    return errorResponse(err);
  }
}
