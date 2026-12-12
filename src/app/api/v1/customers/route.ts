import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { authenticateApiRequest, apiError, parsePaging } from "@/lib/api-auth";
import { ValidationError } from "@/lib/api-helpers";
import { assertWithinLimit } from "@/lib/subscription";
import { listFieldDefs, saveValues, loadValuesFor, missingRequired } from "@/lib/custom-fields";
import { emitEvent } from "@/lib/webhooks";

// Public API: customers.
//
// Shapes here are a contract with other people's software, so fields are
// named and typed deliberately and the internal row is not just echoed —
// an internal rename must not silently break a customer's integration.

type CustomerPayload = {
  id: string;
  code: string;
  businessName: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  city: string | null;
  billingAddress: string | null;
  paymentTermsDays: number;
  creditLimit: number | null;
  notes: string | null;
  customFields: Record<string, string | null>;
  createdAt: string;
  updatedAt: string;
};

export async function GET(req: NextRequest) {
  try {
    const caller = await authenticateApiRequest(req, "READ");
    const { limit, offset } = parsePaging(req);

    const rows = await db
      .select()
      .from(customers)
      .where(eq(customers.organizationId, caller.organizationId))
      .orderBy(customers.createdAt)
      .limit(limit)
      .offset(offset);

    const [{ total }] = await db
      .select({ total: sql<number>`count(*)` })
      .from(customers)
      .where(eq(customers.organizationId, caller.organizationId));

    const defs = await listFieldDefs(caller.organizationId, "CUSTOMER");
    const values = defs.length
      ? await loadValuesFor(caller.organizationId, rows.map((r) => r.id), defs)
      : new Map();

    const data: CustomerPayload[] = rows.map((r) => ({
      id: r.id,
      code: r.code,
      businessName: r.businessName,
      contactPerson: r.contactPerson,
      phone: r.phone,
      email: r.email,
      gstin: r.gstin,
      city: r.city,
      billingAddress: r.billingAddress,
      paymentTermsDays: r.paymentTermsDays,
      creditLimit: r.creditLimit,
      notes: r.notes,
      customFields: values.get(r.id) ?? {},
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));

    return NextResponse.json({ data, pagination: { limit, offset, total: Number(total) } });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const caller = await authenticateApiRequest(req, "READ_WRITE");
    const body = await req.json();

    const businessName = String(body.businessName ?? "").trim();
    if (!businessName) throw new ValidationError("businessName is required.", { businessName: "Required" });

    const email = body.email ? String(body.email).trim() : null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ValidationError("email is not a valid address.", { email: "Invalid" });
    }

    // An integration that re-sends the same record — a retry, a re-run of a
    // nightly sync — must not create duplicates. externalId is matched
    // against the customer code, which is already unique per organization.
    const externalId = body.externalId ? String(body.externalId).trim() : null;
    if (externalId) {
      const [existing] = await db
        .select({ id: customers.id })
        .from(customers)
        .where(and(eq(customers.organizationId, caller.organizationId), eq(customers.code, externalId)))
        .limit(1);
      if (existing) {
        return NextResponse.json(
          { data: { id: existing.id, created: false }, message: "A customer with that externalId already exists." },
          { status: 200 }
        );
      }
    }

    await assertWithinLimit(caller.organizationId, "customers");

    const code = externalId ?? `API-${Date.now().toString(36).toUpperCase()}`;

    const [created] = await db
      .insert(customers)
      .values({
        organizationId: caller.organizationId,
        code,
        businessName,
        contactPerson: body.contactPerson ? String(body.contactPerson).trim() : "",
        phone: body.phone ? String(body.phone).trim() : "",
        email,
        gstin: body.gstin ? String(body.gstin).toUpperCase() : null,
        city: body.city ? String(body.city) : null,
        billingAddress: body.billingAddress ? String(body.billingAddress) : null,
        paymentTermsDays: Number.isFinite(Number(body.paymentTermsDays)) ? Number(body.paymentTermsDays) : 30,
        creditLimit:
          body.creditLimit !== undefined && body.creditLimit !== null && body.creditLimit !== ""
            ? Number(body.creditLimit)
            : null,
        notes: body.notes ? String(body.notes) : null,
      })
      .returning();

    const defs = await listFieldDefs(caller.organizationId, "CUSTOMER");
    if (defs.length) {
      const incoming = (body.customFields ?? {}) as Record<string, unknown>;
      const missing = missingRequired(defs, incoming);
      if (Object.keys(missing).length) {
        await db.delete(customers).where(eq(customers.id, created.id));
        throw new ValidationError("Required custom fields are missing.", missing);
      }
      const saved = await saveValues(caller.organizationId, created.id, defs, incoming);
      if (!saved.ok) {
        await db.delete(customers).where(eq(customers.id, created.id));
        throw new ValidationError("A custom field value was rejected.", saved.errors);
      }
    }

    await emitEvent(caller.organizationId, "customer.created", {
      id: created.id,
      code: created.code,
      businessName: created.businessName,
      phone: created.phone,
      email: created.email,
    });

    return NextResponse.json({ data: { id: created.id, code: created.code, created: true } }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
