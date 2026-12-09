import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { demoRequests } from "@/db/schema";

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
    monthlyInvoiceVolume: body.monthlyInvoiceVolume!,
    estimatedOutstanding: body.estimatedOutstanding!,
    currentAccountingSoftware: body.currentAccountingSoftware!,
    mainChallenge: body.mainChallenge!,
    preferredContactMethod: body.preferredContactMethod!,
    message: body.message ? String(body.message) : null,
  });

  return NextResponse.json({ ok: true });
}
