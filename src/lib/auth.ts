// Real, working authentication: bcrypt-hashed passwords + server-side
// sessions stored in Postgres, referenced by a signed httpOnly cookie.
//
// This is intentionally dependency-light (no external auth SaaS) so the
// whole flow is auditable and works the instant DATABASE_URL is set — but it
// is a credentials/session system, not a full identity platform. See
// docs/DEPLOYMENT.md "Known limitations" for what a later phase should add
// (password reset emails, SSO, 2FA, etc).

import { cookies } from "next/headers";
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { sessions, users, organizations } from "@/db/schema";
import { eq, and, gt } from "drizzle-orm";

const SESSION_COOKIE = "duespilot_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "SESSION_SECRET is not set (or too short). Set a long random value in your environment — see docs/DEPLOYMENT.md."
    );
  }
  return secret;
}

function sign(value: string): string {
  const mac = createHmac("sha256", getSecret()).update(value).digest("hex");
  return `${value}.${mac}`;
}

function verify(signed: string): string | null {
  const idx = signed.lastIndexOf(".");
  if (idx < 0) return null;
  const value = signed.slice(0, idx);
  const mac = signed.slice(idx + 1);
  const expected = createHmac("sha256", getSecret()).update(value).digest("hex");
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return null;
  if (!timingSafeEqual(a, b)) return null;
  return value;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role:
    | "OWNER"
    | "ADMIN"
    | "FINANCE_MANAGER"
    | "ACCOUNTS_EXECUTIVE"
    | "READ_ONLY";
  organizationId: string;
  organizationName: string;
  // True only for DuesPilot's own operating team — see schema.ts comment on
  // users.isPlatformAdmin. Grants access to /dashboard/platform, which lists
  // every signed-up organization across all tenants.
  isPlatformAdmin: boolean;
};

export async function createSession(userId: string): Promise<void> {
  const sessionId = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({ id: sessionId, userId, expiresAt });

  const jar = await cookies();
  jar.set(SESSION_COOKIE, sign(sessionId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (raw) {
    const sessionId = verify(raw);
    if (sessionId) {
      await db.delete(sessions).where(eq(sessions.id, sessionId));
    }
  }
  jar.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const sessionId = verify(raw);
  if (!sessionId) return null;

  const rows = await db
    .select({
      sessionId: sessions.id,
      userId: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      active: users.active,
      isPlatformAdmin: users.isPlatformAdmin,
      organizationId: users.organizationId,
      organizationName: organizations.name,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .innerJoin(organizations, eq(users.organizationId, organizations.id))
    .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, new Date())))
    .limit(1);

  const row = rows[0];
  if (!row || !row.active) return null;

  return {
    id: row.userId,
    name: row.name,
    email: row.email,
    role: row.role,
    organizationId: row.organizationId,
    organizationName: row.organizationName,
    isPlatformAdmin: row.isPlatformAdmin,
  };
}

/** Roles allowed to mutate financial records (everything but Read-only). */
export const CAN_WRITE: SessionUser["role"][] = [
  "OWNER",
  "ADMIN",
  "FINANCE_MANAGER",
  "ACCOUNTS_EXECUTIVE",
];

/** Roles allowed to manage team/users/settings. */
export const CAN_MANAGE_TEAM: SessionUser["role"][] = ["OWNER", "ADMIN"];

export function requireUser(user: SessionUser | null): asserts user is SessionUser {
  if (!user) {
    throw new AuthError("Not authenticated", 401);
  }
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.status = status;
  }
}

export function requireRole(
  user: SessionUser,
  allowed: SessionUser["role"][]
): void {
  if (!allowed.includes(user.role)) {
    throw new AuthError(
      `Your role (${user.role}) does not have permission for this action.`,
      403
    );
  }
}
