import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { inboundEndpoints, inboundReceipts, customers, invoices } from "@/db/schema";
import { and, eq, desc, sql } from "drizzle-orm";
import { rateLimit } from "@/lib/rate-limit";
import { assertWithinLimit, LimitExceededError } from "@/lib/subscription";
import { extractValues, type InboundMapping } from "@/lib/inbound";
import { emitEvent } from "@/lib/webhooks";

// The URL an organization pastes into another platform.
//
// The token in the path is the only credential, so this endpoint is written
// to be safe for a stranger to find: it never reveals whether a token is
// real beyond the status code, never echoes stored data back, and creates
// nothing until the owner has seen real payloads and mapped them.

const MAX_BODY = 256 * 1024;
const KEEP_SAMPLES = 20;

export async function POST(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;

  // Rate limited on the token before any database work, so an unknown or
  // revoked token cannot be used to hammer the lookup.
  const limited = rateLimit(`inbound:${token}`, 60, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ ok: false, error: "Too many requests." }, { status: 429 });
  }

  const [endpoint] = await db
    .select()
    .from(inboundEndpoints)
    .where(eq(inboundEndpoints.token, token))
    .limit(1);

  if (!endpoint) {
    return NextResponse.json({ ok: false, error: "Unknown endpoint." }, { status: 404 });
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY) {
    return NextResponse.json({ ok: false, error: "Payload too large." }, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    // Platforms that send form-encoded bodies are common enough to be worth
    // accepting rather than failing with a message the owner cannot act on.
    const params = new URLSearchParams(raw);
    const obj: Record<string, string> = {};
    for (const [k, v] of params.entries()) obj[k] = v;
    if (Object.keys(obj).length === 0) {
      return NextResponse.json({ ok: false, error: "Body must be JSON or form-encoded." }, { status: 400 });
    }
    payload = obj;
  }

  // Everything is recorded as JSON regardless of how it arrived. The mapping
  // screen reads these back to show the owner real field names, and a
  // form-encoded body stored verbatim would not parse there.
  const normalized = JSON.stringify(payload);

  await db
    .update(inboundEndpoints)
    .set({
      lastReceivedAt: new Date(),
      receivedCount: sql`${inboundEndpoints.receivedCount} + 1`,
    })
    .where(eq(inboundEndpoints.id, endpoint.id));

  const mapping: InboundMapping = endpoint.mapping ? safeParse(endpoint.mapping) : {};

  // Not set up yet: record what arrived so the owner can map from a real
  // example, and say so plainly rather than silently accepting.
  if (!endpoint.active || Object.keys(mapping).length === 0) {
    await record(endpoint, "SAMPLE", normalized, null, "Received before this connection was set up. Map its fields in DuesPilot to start creating records.");
    await trimSamples(endpoint.id);
    return NextResponse.json({
      ok: true,
      stored: "sample",
      message: "Received. Open this connection in DuesPilot to map the fields, then activate it.",
    });
  }

  const values = extractValues(payload, mapping);

  try {
    if (endpoint.entity === "CUSTOMER") {
      return await handleCustomer(endpoint, normalized, values);
    }
    return await handleInvoice(endpoint, normalized, values);
  } catch (err) {
    if (err instanceof LimitExceededError) {
      await record(endpoint, "REJECTED", normalized, null, err.message);
      return NextResponse.json({ ok: false, error: err.message }, { status: 402 });
    }
    console.error("[inbound]", err);
    await record(endpoint, "REJECTED", normalized, null, "Something went wrong handling this payload.");
    return NextResponse.json({ ok: false, error: "Something went wrong handling that payload." }, { status: 500 });
  }
}

type Endpoint = typeof inboundEndpoints.$inferSelect;

async function handleCustomer(endpoint: Endpoint, payloadJson: string, v: Record<string, string>) {
  const businessName = v.businessName?.trim();
  if (!businessName) {
    await record(endpoint, "REJECTED", payloadJson, null, "No business name in the mapped field.");
    return NextResponse.json({ ok: false, error: "Business name is required." }, { status: 422 });
  }

  // Re-sending the same record must not create a second one. Their own id is
  // the reliable key; without it we fall back to the name, since a platform
  // that resends on every edit would otherwise duplicate the customer daily.
  const externalId = v.externalId?.trim() || null;
  const existing = externalId
    ? await db
        .select({ id: customers.id })
        .from(customers)
        .where(and(eq(customers.organizationId, endpoint.organizationId), eq(customers.code, externalId)))
        .limit(1)
    : await db
        .select({ id: customers.id })
        .from(customers)
        .where(and(eq(customers.organizationId, endpoint.organizationId), eq(customers.businessName, businessName)))
        .limit(1);

  if (existing.length) {
    await record(endpoint, "DUPLICATE", payloadJson, existing[0].id, "A matching customer already exists.");
    return NextResponse.json({ ok: true, created: false, id: existing[0].id });
  }

  await assertWithinLimit(endpoint.organizationId, "customers");

  const [created] = await db
    .insert(customers)
    .values({
      organizationId: endpoint.organizationId,
      code: externalId ?? `IN-${Date.now().toString(36).toUpperCase()}`,
      businessName,
      contactPerson: v.contactPerson ?? "",
      phone: v.phone ?? "",
      email: v.email ?? null,
      gstin: v.gstin ? v.gstin.toUpperCase() : null,
      city: v.city ?? null,
      billingAddress: v.billingAddress ?? null,
      paymentTermsDays: toInt(v.paymentTermsDays) ?? 30,
      creditLimit: toNumber(v.creditLimit),
      notes: v.notes ?? null,
    })
    .returning({ id: customers.id, code: customers.code, businessName: customers.businessName });

  await record(endpoint, "CREATED", payloadJson, created.id, `Created customer ${created.businessName}.`);
  await emitEvent(endpoint.organizationId, "customer.created", {
    id: created.id,
    code: created.code,
    businessName: created.businessName,
    source: "inbound",
  });

  return NextResponse.json({ ok: true, created: true, id: created.id });
}

async function handleInvoice(endpoint: Endpoint, payloadJson: string, v: Record<string, string>) {
  const invoiceNumber = v.invoiceNumber?.trim();
  const amount = toNumber(v.amount);
  const dueDate = toDate(v.dueDate);

  const problems: string[] = [];
  if (!invoiceNumber) problems.push("invoice number");
  if (amount === null || amount <= 0) problems.push("a positive amount");
  if (!dueDate) problems.push("a due date we could read");
  if (problems.length) {
    const msg = `Missing or unreadable: ${problems.join(", ")}.`;
    await record(endpoint, "REJECTED", payloadJson, null, msg);
    return NextResponse.json({ ok: false, error: msg }, { status: 422 });
  }

  const [dupe] = await db
    .select({ id: invoices.id })
    .from(invoices)
    .where(and(eq(invoices.organizationId, endpoint.organizationId), eq(invoices.invoiceNumber, invoiceNumber!)))
    .limit(1);
  if (dupe) {
    await record(endpoint, "DUPLICATE", payloadJson, dupe.id, `Invoice ${invoiceNumber} already exists.`);
    return NextResponse.json({ ok: true, created: false, id: dupe.id });
  }

  // Find the customer by their id first, then by name. An invoice for an
  // unknown customer is rejected rather than guessed at — attaching a bill
  // to the wrong buyer is worse than not importing it.
  const customerExternalId = v.customerExternalId?.trim();
  const customerName = v.customerName?.trim();

  let customerId: string | null = null;
  if (customerExternalId) {
    const [c] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.organizationId, endpoint.organizationId), eq(customers.code, customerExternalId)))
      .limit(1);
    customerId = c?.id ?? null;
  }
  if (!customerId && customerName) {
    const matches = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.organizationId, endpoint.organizationId), eq(customers.businessName, customerName)))
      .limit(2);
    // Two customers with the same name is a question, not a match.
    if (matches.length === 1) customerId = matches[0].id;
    else if (matches.length > 1) {
      const msg = `More than one customer is called "${customerName}" — send their ID instead so the right one is used.`;
      await record(endpoint, "REJECTED", payloadJson, null, msg);
      return NextResponse.json({ ok: false, error: msg }, { status: 422 });
    }
  }

  if (!customerId) {
    const msg = customerExternalId || customerName
      ? `No customer matched "${customerExternalId ?? customerName}". Add the customer first, or send a connection that creates customers.`
      : "No customer ID or name was mapped, so there is nothing to attach this invoice to.";
    await record(endpoint, "REJECTED", payloadJson, null, msg);
    return NextResponse.json({ ok: false, error: msg }, { status: 422 });
  }

  await assertWithinLimit(endpoint.organizationId, "invoices");

  const invoiceDate = toDate(v.invoiceDate) ?? new Date();

  const [created] = await db
    .insert(invoices)
    .values({
      organizationId: endpoint.organizationId,
      customerId,
      invoiceNumber: invoiceNumber!,
      amount: amount!,
      invoiceDate,
      dueDate: dueDate!,
      notes: v.notes ?? null,
      status: dueDate!.getTime() < Date.now() ? "OVERDUE" : "UNPAID",
    })
    .returning({ id: invoices.id });

  await record(endpoint, "CREATED", payloadJson, created.id, `Created invoice ${invoiceNumber}.`);
  await emitEvent(endpoint.organizationId, "invoice.created", {
    id: created.id,
    invoiceNumber,
    customerId,
    amount,
    dueDate: dueDate!.toISOString().slice(0, 10),
    source: "inbound",
  });

  return NextResponse.json({ ok: true, created: true, id: created.id });
}

async function record(
  endpoint: Endpoint,
  status: "SAMPLE" | "CREATED" | "DUPLICATE" | "REJECTED",
  payloadJson: string,
  recordId: string | null,
  message: string
) {
  await db.insert(inboundReceipts).values({
    organizationId: endpoint.organizationId,
    endpointId: endpoint.id,
    payload: payloadJson.slice(0, MAX_BODY),
    status,
    recordId,
    message,
  });
}

/** Keep only the most recent samples, so a chatty platform cannot grow this forever. */
async function trimSamples(endpointId: string) {
  const rows = await db
    .select({ id: inboundReceipts.id })
    .from(inboundReceipts)
    .where(eq(inboundReceipts.endpointId, endpointId))
    .orderBy(desc(inboundReceipts.createdAt))
    .limit(KEEP_SAMPLES + 50);
  const stale = rows.slice(KEEP_SAMPLES).map((r) => r.id);
  if (!stale.length) return;
  for (const id of stale) {
    await db.delete(inboundReceipts).where(eq(inboundReceipts.id, id));
  }
}

function safeParse(raw: string): InboundMapping {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? (v as InboundMapping) : {};
  } catch {
    return {};
  }
}

function toNumber(v: string | undefined): number | null {
  if (!v) return null;
  const n = Number(v.replace(/[₹,\s]/g, "").replace(/\/-$/, ""));
  return Number.isFinite(n) ? n : null;
}

function toInt(v: string | undefined): number | null {
  const n = toNumber(v);
  return n === null ? null : Math.round(n);
}

/** Accepts ISO, dd/mm/yyyy and dd-MMM-yyyy — day first, as Indian systems write it. */
function toDate(v: string | undefined): Date | null {
  if (!v) return null;
  const s = v.trim();

  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return build(Number(iso[3]), Number(iso[2]), Number(iso[1]));

  const months: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const named = s.match(/^(\d{1,2})[-\s/]([A-Za-z]{3,})[-\s/](\d{2,4})$/);
  if (named) {
    const m = months[named[2].slice(0, 3).toLowerCase()];
    return m ? build(Number(named[1]), m, expand(Number(named[3]))) : null;
  }

  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmy) return build(Number(dmy[1]), Number(dmy[2]), expand(Number(dmy[3])));

  const loose = new Date(s);
  return isNaN(loose.getTime()) ? null : loose;

  function expand(y: number) {
    return y >= 1000 ? y : y >= 70 ? 1900 + y : 2000 + y;
  }
  function build(d: number, m: number, y: number): Date | null {
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCDate() === d && dt.getUTCMonth() === m - 1 ? dt : null;
  }
}
