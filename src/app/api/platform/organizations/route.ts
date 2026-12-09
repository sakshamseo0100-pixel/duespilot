import { NextResponse } from "next/server";
import { db } from "@/db";
import { organizations, users, customers, invoices } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { getCurrentUser, AuthError } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";

// Cross-tenant view, restricted to DuesPilot's own team (isPlatformAdmin),
// never to a customer's own OWNER role. Lists every organization that
// exists — seeded demo data and real self-service signups alike — with
// enough at-a-glance detail to know who's using the product.
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    if (!user.isPlatformAdmin) {
      throw new AuthError("Platform admin access required.", 403);
    }

    const rows = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        source: organizations.source,
        createdAt: organizations.createdAt,
        userCount: sql<number>`count(distinct ${users.id})`.mapWith(Number),
        customerCount: sql<number>`count(distinct ${customers.id})`.mapWith(Number),
        invoiceCount: sql<number>`count(distinct ${invoices.id})`.mapWith(Number),
      })
      .from(organizations)
      .leftJoin(users, eq(users.organizationId, organizations.id))
      .leftJoin(customers, eq(customers.organizationId, organizations.id))
      .leftJoin(invoices, eq(invoices.organizationId, organizations.id))
      .groupBy(organizations.id)
      .orderBy(organizations.createdAt);

    const owners = await db
      .select({
        organizationId: users.organizationId,
        name: users.name,
        email: users.email,
      })
      .from(users)
      .where(eq(users.role, "OWNER"));

    const ownerByOrg = new Map(owners.map((o) => [o.organizationId, o]));

    return NextResponse.json({
      organizations: rows.map((r) => ({
        ...r,
        owner: ownerByOrg.get(r.id) ?? null,
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
