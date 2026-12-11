import { NextRequest, NextResponse } from "next/server";
import { put, del } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";

const MAX_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ValidationError("No file was provided.");
    if (!ALLOWED_TYPES.includes(file.type)) {
      throw new ValidationError("Only JPG, PNG or WEBP images are supported.");
    }
    if (file.size > MAX_SIZE_BYTES) {
      throw new ValidationError("Image is too large — the limit is 4 MB.");
    }

    const [existing] = await db.select({ avatarUrl: users.avatarUrl }).from(users).where(eq(users.id, user.id)).limit(1);

    const blob = await put(`avatars/${user.id}/${Date.now()}-${file.name}`, file, {
      access: "public",
      addRandomSuffix: true,
    });

    await db.update(users).set({ avatarUrl: blob.url, updatedAt: new Date() }).where(eq(users.id, user.id));

    if (existing?.avatarUrl) {
      try {
        await del(existing.avatarUrl);
      } catch {
        // Old blob may already be gone — not worth failing the request over.
      }
    }

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "user.avatar.update",
      entityType: "User",
      entityId: user.id,
    });

    return NextResponse.json({ avatarUrl: blob.url });
  } catch (err) {
    return errorResponse(err);
  }
}
