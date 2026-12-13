import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { rateLimit } from "@/lib/rate-limit";
import { requireFeature } from "@/lib/subscription";
import {
  sendWhatsAppTemplate,
  normalizeIndianMobile,
  whatsappSetupHint,
  isTemplateProblem,
  WHATSAPP_TEMPLATES,
  HELLO_WORLD_TEMPLATE,
} from "@/lib/whatsapp";

// A one-off send to a number the owner types in, so the whole chain —
// token, phone number id, template approval — is proven before a single
// customer is messaged. Getting this wrong silently is the failure mode
// worth spending an endpoint on.

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);
    await requireFeature(user.organizationId, "WHATSAPP_REMINDERS");

    // This endpoint sends a real message on someone else's infrastructure,
    // so it is worth a tighter limit than an ordinary write.
    const limited = rateLimit(`whatsapp-test:${user.id}`, 5, 60_000);
    if (!limited.allowed) {
      throw new ValidationError("Too many test messages. Wait a minute and try again.");
    }

    const hint = whatsappSetupHint();
    if (hint) throw new ValidationError(hint);

    const body = (await req.json()) as { phone?: string };
    const mobile = normalizeIndianMobile(body.phone);
    if (!mobile) {
      throw new ValidationError(
        "Enter a 10-digit Indian mobile number — that is the only kind WhatsApp can deliver to here.",
        { phone: "e.g. 9876543210" }
      );
    }

    // Two things can be wrong, and they need different fixes: the
    // connection (token, phone number id, recipient allowed) or the
    // template (not created, not approved). So try the real reminder
    // template first, and when only the template is the problem fall back
    // to hello_world — the one template Meta ships pre-approved on every
    // account. That separates "nothing works" from "everything works
    // except the template is still in review", which on day one of a Meta
    // setup is almost always the case.
    const result = await sendWhatsAppTemplate({
      to: mobile,
      templateName: WHATSAPP_TEMPLATES.upcoming.name,
      variables: [
        user.name || "there",
        "DuesPilot",
        "TEST-001",
        "1,000",
        new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }),
        "https://duespilot.com",
      ],
    });

    let outcome = result;
    let usedFallback = false;
    if (!result.ok && isTemplateProblem(result.error)) {
      const fallback = await sendWhatsAppTemplate({
        to: mobile,
        templateName: HELLO_WORLD_TEMPLATE,
        variables: [],
      });
      if (fallback.ok) {
        outcome = fallback;
        usedFallback = true;
      }
    }

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "WHATSAPP_TEST_SEND",
      entityType: "organization",
      entityId: user.organizationId,
      detail: `Test WhatsApp to ${mobile}: ${
        outcome.ok ? (usedFallback ? "connection works, reminder template not approved yet" : "accepted by Meta") : outcome.error
      }`,
    });

    if (!outcome.ok) {
      return NextResponse.json({ ok: false, error: outcome.error }, { status: 200 });
    }
    return NextResponse.json({
      ok: true,
      messageId: outcome.messageId,
      templateApproved: !usedFallback,
      note: usedFallback
        ? `Connection works — a "hello world" test message is on its way. Your reminder template (${WHATSAPP_TEMPLATES.upcoming.name}) is not approved yet, so real reminders still cannot send. Create it in WhatsApp Manager and test again.`
        : "Meta accepted the message. If it does not arrive, check the delivery status in the activity log — accepted is not the same as delivered.",
    });
  } catch (err) {
    return errorResponse(err);
  }
}
