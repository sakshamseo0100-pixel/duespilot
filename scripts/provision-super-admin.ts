// The only way a DuesPilot Super Admin account comes into existence — never
// through the app's UI or any public/self-service flow (see the Admins
// page and POST /api/admin/admins, which can only *promote an existing
// user* and only once a Super Admin is already logged in). The very first
// Super Admin has to be created from here, run by someone with direct
// access to the production database.
//
// Run with: npm run db:provision-super-admin -- someone@duespilot.demo
//
// The person must already have a regular DuesPilot account (sign up first
// at /signup if they don't). This script only adds a platform_admins row
// for them with the SUPER_ADMIN role — it never creates a user, never sets
// or resets a password, and is safe to re-run (it's a no-op if they're
// already an active admin).

import "dotenv/config";
import { db } from "../src/db";
import { users, platformAdmins } from "../src/db/schema";
import { eq, isNull, and } from "drizzle-orm";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error("Usage: npm run db:provision-super-admin -- someone@example.com");
    process.exit(1);
  }

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user) {
    console.error(`No account found for ${email}. They must sign up at /signup first.`);
    process.exit(1);
  }

  const [existing] = await db
    .select()
    .from(platformAdmins)
    .where(and(eq(platformAdmins.userId, user.id), isNull(platformAdmins.revokedAt)))
    .limit(1);
  if (existing) {
    console.log(`${email} is already a platform admin (${existing.roleId}). Nothing to do.`);
    process.exit(0);
  }

  await db.insert(platformAdmins).values({
    userId: user.id,
    roleId: "SUPER_ADMIN",
    grantedByUserId: user.id, // self-referential: this is the out-of-band root action
  });
  await db.update(users).set({ isPlatformAdmin: true }).where(eq(users.id, user.id));

  console.log(`${email} is now a Super Admin.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
