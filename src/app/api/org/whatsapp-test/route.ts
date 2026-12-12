import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError, audit } from "@/lib/api-helpers";
import { rateLimit } from "@/lib/rate-limit";
import {
  sendWhatsAppTemplate,
  normalizeIndianMobile,
  whatsappSetupHint,
  WHATSAPP_TEMPLATES,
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

    // Sent as the real upcoming-due template, because that is what proves
    // the template is approved. A plain text message would succeed even
    // with no template approved and give false confidence.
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

    await audit({
      organizationId: user.organizationId,
      userId: user.id,
      action: "WHATSAPP_TEST_SEND",
      entityType: "organization",
      entityId: user.organizationId,
      detail: `Test WhatsApp to ${mobile}: ${result.ok ? "accepted by Meta" : result.error}`,
    });

    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 200 });
    }
    return NextResponse.json({
      ok: true,
      messageId: result.messageId,
      note: "Meta accepted the message. If it does not arrive, check the delivery status in the activity log — accepted is not the same as delivered.",
    });
  } catch (err) {
    return errorResponse(err);
  }
}
