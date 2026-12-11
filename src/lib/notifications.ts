// The top-right notification bell. A notification is a real, persisted row
// (not just a UI toast) so "mark as read" has somewhere to write to and a
// returning user sees what they missed. notify() is called from the normal
// write-path routes (payments, disputes, follow-ups, subscription changes,
// support tickets) right after their own logic succeeds — it never blocks
// or fails the underlying action: every call site wraps it in try/catch and
// logs rather than throws, the same convention already used for email in
// src/lib/email.ts.

import { db } from "@/db";
import { notifications, users } from "@/db/schema";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";

export type NotificationType = "PAYMENT" | "FOLLOWUP" | "DISPUTE" | "TICKET" | "SUBSCRIPTION" | "SYSTEM";

export async function notify(params: {
  organizationId: string;
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
  entityType?: string;
  entityId?: string;
}): Promise<void> {
  try {
    await db.insert(notifications).values({
      organizationId: params.organizationId,
      userId: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
      link: params.link,
      entityType: params.entityType,
      entityId: params.entityId,
    });
  } catch (err) {
    // A failed notification write must never break the action that
    // triggered it (recording a payment, replying to a ticket, etc).
    console.error("[notifications] failed to write notification:", err);
  }
}

/** Notify every OWNER/ADMIN in an organization — used for org-wide events
 * like a subscription change, where there's no single "assigned" person. */
export async function notifyOrgManagers(params: {
  organizationId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
  entityType?: string;
  entityId?: string;
}): Promise<void> {
  const managers = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.organizationId, params.organizationId),
        eq(users.active, true),
        inArray(users.role, ["OWNER", "ADMIN"])
      )
    );
  await Promise.all(
    managers.map((m) =>
      notify({
        organizationId: params.organizationId,
        userId: m.id,
        type: params.type,
        title: params.title,
        body: params.body,
        link: params.link,
        entityType: params.entityType,
        entityId: params.entityId,
      })
    )
  );
}

export async function listNotifications(params: { userId: string; limit?: number }) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, params.userId))
    .orderBy(desc(notifications.createdAt))
    .limit(params.limit ?? 30);
}

export async function unreadCount(userId: string): Promise<number> {
  const rows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return rows.length;
}

export async function markRead(userId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), inArray(notifications.id, ids)));
}

export async function markAllRead(userId: string): Promise<void> {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
}
