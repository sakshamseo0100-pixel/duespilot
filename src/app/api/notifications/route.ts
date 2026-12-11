import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";
import { listNotifications, unreadCount, markAllRead } from "@/lib/notifications";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const [items, unread] = await Promise.all([
      listNotifications({ userId: user.id, limit: 30 }),
      unreadCount(user.id),
    ]);

    return NextResponse.json({ items, unreadCount: unread });
  } catch (err) {
    return errorResponse(err);
  }
}

// Mark every notification read in one call (used by "Mark all as read").
export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    await markAllRead(user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
