// Server-only support ticket helpers (ticket number generation, author name
// lookups) — kept separate from src/lib/tickets.ts (labels/type-guards)
// specifically so that client-safe file never pulls the Postgres driver
// into a client bundle. Import this only from API routes / server code.

import { db } from "@/db";
import { supportTickets, supportTicketMessages, users, platformAdmins } from "@/db/schema";
import { and, gte, lt, sql, inArray, eq } from "drizzle-orm";

// Generates "DP-<year>-00001", sequential within the year.
export async function generateTicketNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const yearEnd = new Date(Date.UTC(year + 1, 0, 1));

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(supportTickets)
    .where(and(gte(supportTickets.createdAt, yearStart), lt(supportTickets.createdAt, yearEnd)));

  const next = Number(count) + 1;
  return `DP-${year}-${String(next).padStart(5, "0")}`;
}

type TicketMessage = typeof supportTicketMessages.$inferSelect;

// Batches the two lookups needed to show a human name next to each
// message (the customer author, or the admin author) instead of a raw id.
// A SYSTEM-authored message (status changes) has no author name at all.
export async function attachAuthorNames<T extends TicketMessage>(
  messages: T[]
): Promise<(T & { authorName: string | null })[]> {
  const userIds = [...new Set(messages.map((m) => m.authorUserId).filter((v): v is string => !!v))];
  const adminIds = [...new Set(messages.map((m) => m.authorAdminId).filter((v): v is string => !!v))];

  const [userRows, adminRows] = await Promise.all([
    userIds.length > 0
      ? db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, userIds))
      : Promise.resolve([] as { id: string; name: string }[]),
    adminIds.length > 0
      ? db
          .select({ id: platformAdmins.id, name: users.name })
          .from(platformAdmins)
          .innerJoin(users, eq(platformAdmins.userId, users.id))
          .where(inArray(platformAdmins.id, adminIds))
      : Promise.resolve([] as { id: string; name: string }[]),
  ]);

  const userNameById = new Map(userRows.map((r) => [r.id, r.name]));
  const adminNameById = new Map(adminRows.map((r) => [r.id, r.name]));

  return messages.map((m) => ({
    ...m,
    authorName:
      m.authorType === "CUSTOMER"
        ? (m.authorUserId && userNameById.get(m.authorUserId)) || "Customer"
        : m.authorType === "ADMIN"
          ? (m.authorAdminId && adminNameById.get(m.authorAdminId)) || "DuesPilot Support"
          : null,
  }));
}
