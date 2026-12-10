import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { users, organizations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { createSession } from "@/lib/auth";
import { audit } from "@/lib/api-helpers";
import { googleOAuthConfigured, exchangeCodeForProfile } from "@/lib/google-oauth";
import { sendSignupAlert } from "@/lib/email";
import { changePlan } from "@/lib/subscription";

const STATE_COOKIE = "duespilot_google_state";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;

  if (!googleOAuthConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=google_not_configured`);
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const expectedState = req.cookies.get(STATE_COOKIE)?.value;

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(`${origin}/login?error=google_state_mismatch`);
  }

  let profile;
  try {
    profile = await exchangeCodeForProfile(code, origin);
  } catch (err) {
    console.error("[google-oauth] callback failed:", err);
    return NextResponse.redirect(`${origin}/login?error=google_exchange_failed`);
  }

  if (!profile.email_verified) {
    return NextResponse.redirect(`${origin}/login?error=google_email_unverified`);
  }

  // 1. Already linked to this Google account.
  let [user] = await db
    .select({
      id: users.id,
      active: users.active,
    })
    .from(users)
    .where(eq(users.googleId, profile.sub))
    .limit(1);

  if (!user) {
    // 2. An account with this email exists (e.g. signed up with a password
    //    earlier) — link Google to it rather than creating a duplicate.
    const [byEmail] = await db
      .select({ id: users.id, active: users.active })
      .from(users)
      .where(eq(users.email, profile.email))
      .limit(1);

    if (byEmail) {
      await db.update(users).set({ googleId: profile.sub }).where(eq(users.id, byEmail.id));
      user = byEmail;
    } else {
      // 3. Brand new signup via Google.
      const [org] = await db
        .insert(organizations)
        .values({ name: `${profile.name}'s Organization`, source: "SIGNUP" })
        .returning();

      const [created] = await db
        .insert(users)
        .values({
          organizationId: org.id,
          name: profile.name,
          email: profile.email,
          googleId: profile.sub,
          role: "OWNER",
        })
        .returning();

      await audit({
        organizationId: org.id,
        userId: created.id,
        action: "org.signup",
        entityType: "Organization",
        entityId: org.id,
        detail: `${profile.name} <${profile.email}> signed up via Google and created "${org.name}"`,
      });

      await changePlan({
        organizationId: org.id,
        toPlanKey: "FREE",
        actorUserId: created.id,
        eventType: "SIGNUP_FREE",
        detail: "Assigned automatically at signup (Google).",
      });

      user = created;

      void sendSignupAlert({
        businessName: org.name,
        ownerName: profile.name,
        ownerEmail: profile.email,
        via: "Google",
      });
    }
  }

  if (!user.active) {
    return NextResponse.redirect(`${origin}/login?error=account_disabled`);
  }

  await createSession(user.id);
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));

  const res = NextResponse.redirect(`${origin}/dashboard`);
  res.cookies.delete(STATE_COOKIE);
  return res;
}
