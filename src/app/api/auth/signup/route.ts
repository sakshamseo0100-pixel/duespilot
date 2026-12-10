import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { users, organizations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { hashPassword, createSession } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/api-helpers";
import { sendSignupAlert } from "@/lib/email";
import { changePlan } from "@/lib/subscription";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Public, self-service signup: creates a brand new organization and its
// first user (role OWNER) in one step, then logs them straight in. This is
// the entry point for a business discovering DuesPilot on its own (organic
// search, word of mouth, etc.) rather than being provisioned by hand.
export async function POST(req: NextRequest) {
  let body: {
    businessName?: string;
    name?: string;
    email?: string;
    password?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const businessName = (body.businessName ?? "").trim();
  const name = (body.name ?? "").trim();
  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";

  const fields: Record<string, string> = {};
  if (!businessName) fields.businessName = "Business name is required.";
  if (!name) fields.name = "Your name is required.";
  if (!email || !EMAIL_RE.test(email)) fields.email = "A valid email is required.";
  if (!password || password.length < 8) {
    fields.password = "Password must be at least 8 characters.";
  }
  if (Object.keys(fields).length > 0) {
    return NextResponse.json(
      { error: "Please fix the highlighted fields.", fields },
      { status: 400 }
    );
  }

  // Light abuse guard on top of the unique-email constraint below.
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const limited = rateLimit(`signup:${ip}`, 10, 10 * 60 * 1000);
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many signup attempts. Please wait a few minutes and try again." },
      { status: 429 }
    );
  }

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existing.length > 0) {
    return NextResponse.json(
      {
        error: "Please fix the highlighted fields.",
        fields: { email: "An account with this email already exists." },
      },
      { status: 400 }
    );
  }

  const passwordHash = await hashPassword(password);

  const [org] = await db
    .insert(organizations)
    .values({ name: businessName, source: "SIGNUP" })
    .returning();

  const [user] = await db
    .insert(users)
    .values({
      organizationId: org.id,
      name,
      email,
      passwordHash,
      role: "OWNER",
    })
    .returning();

  await audit({
    organizationId: org.id,
    userId: user.id,
    action: "org.signup",
    entityType: "Organization",
    entityId: org.id,
    detail: `${name} <${email}> signed up and created "${businessName}"`,
  });

  // Every new organization starts on the Free plan — no payment info is
  // ever asked for during signup, and nothing here charges anything.
  await changePlan({
    organizationId: org.id,
    toPlanKey: "FREE",
    actorUserId: user.id,
    eventType: "SIGNUP_FREE",
    detail: "Assigned automatically at signup.",
  });

  await createSession(user.id);

  // Fire-and-forget — never block or fail signup on an alert-email hiccup.
  void sendSignupAlert({
    businessName,
    ownerName: name,
    ownerEmail: email,
    via: "Email/Password",
  });

  return NextResponse.json(
    {
      id: user.id,
      name: user.name,
      role: user.role,
      organizationId: org.id,
      organizationName: org.name,
    },
    { status: 201 }
  );
}
