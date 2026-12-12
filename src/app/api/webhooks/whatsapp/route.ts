import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { reminderLogs } from "@/db/schema";
import { eq } from "drizzle-orm";

// Delivery receipts from Meta.
//
// Accepting a message is not delivering it: a number can be wrong, the
// handset can be off for days, or the user can block the business. Without
// this webhook every WhatsApp reminder would read as "sent" in the activity
// log whether or not it ever arrived — which is exactly the kind of false
// comfort that makes an owner stop chasing someone they should be chasing.
//
// Configure in Meta: Webhooks > WhatsApp > messages, callback URL
// https://<your-domain>/api/webhooks/whatsapp with the verify token set in
// WHATSAPP_VERIFY_TOKEN.

// Meta performs a GET handshake when the webhook is first saved and echoes
// back the challenge only if the verify token matches.
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");

  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!expected) {
    return NextResponse.json({ error: "WHATSAPP_VERIFY_TOKEN is not set on this deployment." }, { status: 503 });
  }
  if (mode === "subscribe" && token === expected && challenge) {
    return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return NextResponse.json({ error: "Verification failed." }, { status: 403 });
}

type StatusEntry = {
  id?: string;
  status?: string;
  timestamp?: string;
  errors?: { title?: string; message?: string; code?: number }[];
};

export async function POST(req: NextRequest) {
  // Anyone can POST here, so this endpoint only ever moves a delivery status
  // forward on a row we already wrote, matched by Meta's own message id. It
  // never creates rows and never reads anything back to the caller.
  try {
    const body = (await req.json().catch(() => null)) as {
      entry?: { changes?: { value?: { statuses?: StatusEntry[] } }[] }[];
    } | null;

    const statuses: StatusEntry[] = [];
    for (const entry of body?.entry ?? []) {
      for (const change of entry.changes ?? []) {
        for (const st of change.value?.statuses ?? []) statuses.push(st);
      }
    }

    let updated = 0;
    for (const st of statuses) {
      if (!st.id || !st.status) continue;
      const failed = st.status === "failed" || st.status === "undelivered";
      const errText = st.errors?.map((e) => e.message || e.title).filter(Boolean).join("; ") || null;

      const res = await db
        .update(reminderLogs)
        .set({
          deliveryStatus: st.status,
          deliveryUpdatedAt: new Date(),
          // A reminder Meta accepted but could not deliver is not a send.
          // Flip it so the activity log and the owner's digest both show it
          // as a failure rather than quietly leaving it green.
          ...(failed ? { status: "FAILED" as const, errorMessage: errText ?? `WhatsApp reported "${st.status}".` } : {}),
        })
        .where(eq(reminderLogs.providerMessageId, st.id))
        .returning({ id: reminderLogs.id });
      updated += res.length;
    }

    // Always 200: Meta retries aggressively on anything else, and a receipt
    // for a message we have no record of is not an error worth retrying.
    return NextResponse.json({ received: statuses.length, updated });
  } catch {
    return NextResponse.json({ received: 0, updated: 0 });
  }
}
