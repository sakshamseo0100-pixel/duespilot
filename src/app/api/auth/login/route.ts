import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { users, organizations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { verifyPassword, createSession } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  let body: { email?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 }
    );
  }

  // Brute-force guard: 10 attempts / 5 minutes per email+IP pair. See
  // src/lib/rate-limit.ts for the known limitation (single-instance only).
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const limited = rateLimit(`login:${email}:${ip}`, 10, 5 * 60 * 1000);
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait a few minutes and try again." },
      { status: 429 }
    );
  }

  const rows = await db
    .select({
      id: users.id,
      passwordHash: users.passwordHash,
      active: users.active,
      name: users.name,
      role: users.role,
      organizationId: users.organizationId,
      organizationName: organizations.name,
    })
    .from(users)
    .innerJoin(organizations, eq(users.organizationId, organizations.id))
    .where(eq(users.email, email))
    .limit(1);

  const user = rows[0];

  // Deliberately generic error — do not reveal whether the email exists.
  const genericError = NextResponse.json(
    { error: "Invalid email or password." },
    { status: 401 }
  );

  if (!user || !user.active) return genericError;

  // A Google-only account has no password set — it must sign in via
  // "Continue with Google" instead.
  if (!user.passwordHash) return genericError;

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) return genericError;

  // Independent writes (new session row, last-login timestamp) — run them
  // concurrently instead of back-to-back. Each round trip to the database
  // costs real network latency on its own, and neither write depends on
  // the other's result, so there is nothing to gain from serializing them.
  await Promise.all([
    createSession(user.id),
    db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id)),
  ]);

  return NextResponse.json({
    id: user.id,
    name: user.name,
    role: user.role,
    organizationId: user.organizationId,
    organizationName: user.organizationName,
  });
}
