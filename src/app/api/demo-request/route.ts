import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { demoRequests } from "@/db/schema";
import { hubspotConfigured, upsertHubspotContact } from "@/lib/hubspot";

type DemoRequestPayload = {
  fullName: string;
  businessName: string;
  businessEmail: string;
  phone: string;
  industry: string;
  city: string;
  // No longer collected on the public form (trimmed to reduce friction) —
  // kept optional here so older form payloads cached in a browser tab
  // during deploy don't suddenly fail, and so the fields stay nullable in
  // the DB rather than requiring a value that no longer exists in the UI.
  monthlyInvoiceVolume?: string;
  estimatedOutstanding?: string;
  currentAccountingSoftware?: string;
  mainChallenge?: string;
  preferredContactMethod?: string;
  message?: string;
};

const REQUIRED_FIELDS: (keyof DemoRequestPayload)[] = [
  "fullName",
  "businessName",
  "businessEmail",
  "phone",
  "industry",
  "city",
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^(\+91[\s-]?)?[6-9]\d{9}$/;

export async function POST(request: NextRequest) {
  let body: Partial<DemoRequestPayload>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  }

  const missing = REQUIRED_FIELDS.filter((f) => !body[f] || String(body[f]).trim() === "");
  if (missing.length > 0) {
    return NextResponse.json(
      { ok: false, error: `Missing required fields: ${missing.join(", ")}` },
      { status: 400 }
    );
  }

  if (!EMAIL_RE.test(body.businessEmail!)) {
    return NextResponse.json({ ok: false, error: "Invalid business email." }, { status: 400 });
  }

  if (!PHONE_RE.test(body.phone!.replace(/\s+/g, ""))) {
    return NextResponse.json({ ok: false, error: "Invalid Indian phone number." }, { status: 400 });
  }

  await db.insert(demoRequests).values({
    fullName: body.fullName!,
    businessName: body.businessName!,
    businessEmail: body.businessEmail!,
    phone: body.phone!,
    industry: body.industry!,
    city: body.city!,
    monthlyInvoiceVolume: body.monthlyInvoiceVolume ? String(body.monthlyInvoiceVolume) : null,
    estimatedOutstanding: body.estimatedOutstanding ? String(body.estimatedOutstanding) : null,
    currentAccountingSoftware: body.currentAccountingSoftware ? String(body.currentAccountingSoftware) : null,
    mainChallenge: body.mainChallenge ? String(body.mainChallenge) : null,
    preferredContactMethod: body.preferredContactMethod ? String(body.preferredContactMethod) : null,
    message: body.message ? String(body.message) : null,
  });

  // Push to HubSpot when configured. Fire-and-forget from the visitor's
  // point of view: the lead is already in our DB, and a CRM hiccup must
  // never turn into an error on the public form.
  if (hubspotConfigured()) {
    const synced = await upsertHubspotContact({
      fullName: body.fullName!,
      businessName: body.businessName!,
      businessEmail: body.businessEmail!,
      phone: body.phone!,
      industry: body.industry!,
      city: body.city!,
      message: body.message ?? null,
    });
    if (!synced.ok) console.error("[hubspot] lead sync failed:", synced.error);
  }

  return NextResponse.json({ ok: true });
}
