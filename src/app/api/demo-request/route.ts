import { NextResponse } from "next/server";

// ---------------------------------------------------------------------------
// Demo request intake endpoint.
//
// PRODUCTION TODO:
// This currently validates the payload and returns success, but does not
// persist the lead anywhere. Before going live, wire this up to:
//   1. A database insert (see docs/DATABASE_SCHEMA.md — "leads" / "demo_requests" table), and/or
//   2. A CRM or email notification (e.g. via a transactional email provider).
// Required environment variables for a real integration are documented in
// docs/DEPLOYMENT.md.
// ---------------------------------------------------------------------------

type DemoRequestPayload = {
  fullName: string;
  businessName: string;
  businessEmail: string;
  phone: string;
  industry: string;
  city: string;
  monthlyInvoiceVolume: string;
  estimatedOutstanding: string;
  currentAccountingSoftware: string;
  mainChallenge: string;
  preferredContactMethod: string;
  message?: string;
};

const REQUIRED_FIELDS: (keyof DemoRequestPayload)[] = [
  "fullName",
  "businessName",
  "businessEmail",
  "phone",
  "industry",
  "city",
  "monthlyInvoiceVolume",
  "estimatedOutstanding",
  "currentAccountingSoftware",
  "mainChallenge",
  "preferredContactMethod",
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^(\+91[\s-]?)?[6-9]\d{9}$/;

export async function POST(request: Request) {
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

  // No persistence layer is connected in this environment. Log server-side
  // only, for local/dev visibility — replace with a real datastore write.
  console.log("[demo-request] received (not persisted):", {
    ...body,
    receivedAt: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true });
}
