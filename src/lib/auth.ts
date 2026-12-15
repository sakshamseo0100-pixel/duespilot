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
// Native (N-API/Rust) bcrypt instead of bcryptjs's pure-JS implementation.
// Produces and verifies the exact same $2b$ hash format, so every password
// already stored by bcryptjs keeps working unchanged — this is a drop-in
// swap, not a migration. It exists because bcryptjs's pure-JS hashing took
// ~500ms per login on Vercel's serverless CPUs (measured directly against
// production); native bcrypt does the same cost-10 work in a few ms.
import bcrypt from "@node-rs/bcrypt";
import { db } from "@/db";
import {
  sessions,
  users,
  organizations,
  platformAdmins,
  supportAccessSessions,
} from "@/db/schema";
import { eq, and, gt, isNull } from "drizzle-orm";

const SESSION_COOKIE = "duespilot_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

// A time-limited "act as this organization" session — see
// organisation_entitlements' neighboring comment in schema.ts and
// src/lib/admin.ts. Separate cookie from the admin's own session, so
// starting/ending one never logs the admin out of their real identity.
const SUPPORT_SESSION_COOKIE = "duespilot_support_session";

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
  return bcrypt.hash(plain, { cost: 10 });
}

export async function verifyPassword(
  plain: string,
  hash: string
): Promise<boolean> {
  // Verifies hashes from either library — bcrypt is bcrypt, the $2b$ format
  // doesn't care which implementation created it. Every password already
  // stored by the old bcryptjs-based hashPassword keeps working unchanged.
  return bcrypt.compare(plain, hash);
}

export type PlatformAdminRole = "SUPER_ADMIN" | "SUPPORT_AGENT";

export type SupportSessionInfo = {
  id: string;
  reason: string;
  expiresAt: Date;
  // The admin's own real organization, so the UI can offer "back to admin"
  // without re-querying anything.
  homeOrganizationId: string;
  homeOrganizationName: string;
};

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
  orgStatus: "ACTIVE" | "SUSPENDED";
  // True only for DuesPilot's own operating team — see the platform_admins
  // table in schema.ts (the actual source of truth; this field and the
  // users.is_platform_admin column are both derived from it). Grants access
  // to the /admin shell, which manages every signed-up organization.
  isPlatformAdmin: boolean;
  platformAdminRole: PlatformAdminRole | null;
  avatarUrl: string | null;
  // Present only when getCurrentUser() is returning a platform admin's
  // identity layered onto a target organization via an active support
  // session (see supportAccessSessions in schema.ts). null for every normal
  // request, including a platform admin's own /admin pages.
  supportSession: SupportSessionInfo | null;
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

  // Logging out always ends any in-progress support session too, rather
  // than leaving it silently active until it expires on its own.
  const supportRaw = jar.get(SUPPORT_SESSION_COOKIE)?.value;
  if (supportRaw) {
    const supportSessionId = verify(supportRaw);
    if (supportSessionId) {
      await db
        .update(supportAccessSessions)
        .set({ endedAt: new Date() })
        .where(and(eq(supportAccessSessions.id, supportSessionId), isNull(supportAccessSessions.endedAt)));
    }
  }
  jar.delete(SUPPORT_SESSION_COOKIE);
}

// Resolves the real, logged-in identity from the session cookie — no
// support-session swapping. This is what /admin pages and APIs use, so a
// platform admin always sees their true identity there even while a
// support session is active for some other organization.
async function resolveRealUser(): Promise<SessionUser | null> {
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
      organizationId: users.organizationId,
      organizationName: organizations.name,
      orgStatus: organizations.status,
      platformAdminRoleId: platformAdmins.roleId,
      avatarUrl: users.avatarUrl,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .innerJoin(organizations, eq(users.organizationId, organizations.id))
    .leftJoin(
      platformAdmins,
      and(eq(platformAdmins.userId, users.id), isNull(platformAdmins.revokedAt))
    )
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
    orgStatus: row.orgStatus,
    isPlatformAdmin: row.platformAdminRoleId !== null,
    platformAdminRole: (row.platformAdminRoleId as PlatformAdminRole | null) ?? null,
    avatarUrl: row.avatarUrl,
    supportSession: null,
  };
}

/** The real, logged-in identity — ignores any active support session. Use
 * this (not getCurrentUser) for everything under /admin. */
export async function getRealAdminUser(): Promise<SessionUser | null> {
  return resolveRealUser();
}

// Used by every existing /dashboard page and /api route (all ~30 of them,
// unchanged). For a normal user this is just their own identity. For a
// platform admin with an active, unexpired support session, it transparently
// returns their identity layered onto the *target* organization instead —
// so every existing route works against that org's data without having been
// individually rewritten. The admin's own user id is preserved (so anything
// that records an actor still names the real person), but role becomes
// OWNER and organizationId/organizationName become the target org's.
export async function getCurrentUser(): Promise<SessionUser | null> {
  const real = await resolveRealUser();
  if (!real) return null;
  if (!real.isPlatformAdmin) return real;

  const jar = await cookies();
  const raw = jar.get(SUPPORT_SESSION_COOKIE)?.value;
  if (!raw) return real;
  const supportSessionId = verify(raw);
  if (!supportSessionId) return real;

  const rows = await db
    .select({
      id: supportAccessSessions.id,
      adminUserId: supportAccessSessions.adminUserId,
      organizationId: supportAccessSessions.organizationId,
      organizationName: organizations.name,
      orgStatus: organizations.status,
      reason: supportAccessSessions.reason,
      expiresAt: supportAccessSessions.expiresAt,
      endedAt: supportAccessSessions.endedAt,
    })
    .from(supportAccessSessions)
    .innerJoin(organizations, eq(supportAccessSessions.organizationId, organizations.id))
    .where(eq(supportAccessSessions.id, supportSessionId))
    .limit(1);

  const session = rows[0];
  // Tied to the real admin's own id so one admin's support cookie can never
  // be replayed as another's, not expired, not ended — otherwise fall back
  // to the admin's real identity silently (their /admin session itself
  // stays valid even if the support session lapsed).
  if (
    !session ||
    session.adminUserId !== real.id ||
    session.endedAt !== null ||
    session.expiresAt.getTime() < Date.now()
  ) {
    return real;
  }

  return {
    id: real.id,
    name: real.name,
    email: real.email,
    role: "OWNER",
    organizationId: session.organizationId,
    organizationName: session.organizationName,
    orgStatus: session.orgStatus,
    isPlatformAdmin: true,
    platformAdminRole: real.platformAdminRole,
    avatarUrl: real.avatarUrl,
    supportSession: {
      id: session.id,
      reason: session.reason,
      expiresAt: session.expiresAt,
      homeOrganizationId: real.organizationId,
      homeOrganizationName: real.organizationName,
    },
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
  // A suspended organization is blocked from every write — checked here
  // because almost every mutating API route already calls requireRole()
  // right after getCurrentUser(), so this one change covers them all
  // without touching each route individually. Platform admins (including
  // while in a support session) are never blocked by their own check, so
  // they can still act on a suspended org to help resolve the suspension.
  if (user.orgStatus === "SUSPENDED" && !user.isPlatformAdmin) {
    throw new AuthError(
      "This account has been suspended. Contact DuesPilot support for help.",
      403
    );
  }
  if (!allowed.includes(user.role)) {
    throw new AuthError(
      `Your role (${user.role}) does not have permission for this action.`,
      403
    );
  }
}
