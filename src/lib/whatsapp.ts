// WhatsApp sending via Meta's WhatsApp Cloud API — plain fetch, no SDK,
// matching how src/lib/email.ts talks to Resend.
//
// SETUP (what the owner has to do before any of this sends anything):
//   1. Create a Meta Business account and add the WhatsApp product at
//      https://developers.facebook.com — you need a business phone number
//      that is NOT already registered on the normal WhatsApp app.
//   2. Copy the Phone Number ID and a permanent access token into
//      WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN.
//   3. Submit the message templates below for approval in the WhatsApp
//      Manager. Meta requires a pre-approved template for any message you
//      send first — you cannot send free text to someone who has not
//      messaged you in the last 24 hours, which is always the case for a
//      payment reminder. Approval usually takes a few hours.
//   4. Set WHATSAPP_VERIFY_TOKEN to any random string and paste the same
//      value into the webhook config, so delivery receipts come back.
//
// Until those are set every function here is a no-op that reports why, and
// the reminder engine falls back to email. Nothing silently pretends to send.

const API_VERSION = "v21.0";

export function whatsappConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

/** What is missing, in words an owner can act on. */
export function whatsappSetupHint(): string | null {
  const missing: string[] = [];
  if (!process.env.WHATSAPP_ACCESS_TOKEN) missing.push("WHATSAPP_ACCESS_TOKEN");
  if (!process.env.WHATSAPP_PHONE_NUMBER_ID) missing.push("WHATSAPP_PHONE_NUMBER_ID");
  if (!missing.length) return null;
  return `WhatsApp is not connected yet — ${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} not set.`;
}

/**
 * Normalize an Indian phone number to the digits-only international form
 * the Cloud API expects (no +, no spaces): 919876543210.
 *
 * Customers' numbers are typed by hand into this CRM, so they arrive as
 * "+91 98765 43210", "098765 43210", "9876543210" and worse. A wrong number
 * here means a payment reminder goes to a stranger, so anything that is not
 * recognisably a 10-digit Indian mobile is rejected rather than guessed at.
 */
export function normalizeIndianMobile(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");

  // 10-digit mobile: must start 6-9. Landlines and short codes are not on
  // WhatsApp, so they are not "almost right" — they are wrong.
  if (digits.length === 10) return /^[6-9]/.test(digits) ? `91${digits}` : null;

  // 0-prefixed STD form.
  if (digits.length === 11 && digits.startsWith("0")) {
    const m = digits.slice(1);
    return /^[6-9]/.test(m) ? `91${m}` : null;
  }

  // Already country-coded.
  if (digits.length === 12 && digits.startsWith("91")) {
    const m = digits.slice(2);
    return /^[6-9]/.test(m) ? digits : null;
  }

  // 00 international prefix.
  if (digits.length === 14 && digits.startsWith("0091")) {
    const m = digits.slice(4);
    return /^[6-9]/.test(m) ? `91${m}` : null;
  }

  return null;
}

/**
 * The one template every WhatsApp account has from day one. Meta ships it
 * pre-approved on the free test number, so it is the only thing that can
 * prove the token and phone number id work before any template of our own
 * has been through approval.
 */
export const HELLO_WORLD_TEMPLATE = "hello_world";

/** Template missing or not yet approved — distinct from a broken connection. */
export function isTemplateProblem(error: string | undefined): boolean {
  return Boolean(error && /template/i.test(error));
}

export type WhatsAppResult = {
  ok: boolean;
  /** Meta's message id, for matching delivery receipts to the send. */
  messageId?: string;
  error?: string;
  /** True when the failure is the setup, not the message — worth falling back on. */
  notConfigured?: boolean;
};

/**
 * Send an approved template message.
 *
 * `variables` fill the template's {{1}}, {{2}}… placeholders in order. Meta
 * rejects a body variable containing a newline or four consecutive spaces,
 * so those are flattened rather than being allowed to fail the whole send.
 */
export async function sendWhatsAppTemplate(params: {
  to: string;
  templateName: string;
  languageCode?: string;
  variables: string[];
}): Promise<WhatsAppResult> {
  const hint = whatsappSetupHint();
  if (hint) return { ok: false, error: hint, notConfigured: true };

  const to = normalizeIndianMobile(params.to);
  if (!to) return { ok: false, error: `"${params.to}" is not a valid Indian mobile number.` };

  const body = {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: params.templateName,
      language: { code: params.languageCode ?? "en" },
      components: params.variables.length
        ? [
            {
              type: "body",
              parameters: params.variables.map((v) => ({
                type: "text",
                text: String(v).replace(/\s*\n\s*/g, " ").replace(/ {4,}/g, " ").trim() || "-",
              })),
            },
          ]
        : [],
    },
  };

  try {
    const res = await fetch(
      `https://graph.facebook.com/${API_VERSION}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );

    const json = (await res.json().catch(() => null)) as
      | { messages?: { id: string }[]; error?: { message?: string; code?: number; error_subcode?: number } }
      | null;

    if (!res.ok) {
      return { ok: false, error: describeMetaError(res.status, json?.error) };
    }
    return { ok: true, messageId: json?.messages?.[0]?.id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Unknown WhatsApp send error" };
  }
}

/**
 * Meta's errors are terse and numeric. Translate the ones an owner will
 * actually hit into something they can act on, and pass the rest through
 * rather than inventing an explanation.
 */
function describeMetaError(status: number, err?: { message?: string; code?: number; error_subcode?: number }): string {
  const code = err?.code;
  if (code === 190) return "The WhatsApp access token has expired or been revoked. Generate a new permanent token in Meta Business settings.";
  if (code === 132001) return "That message template has not been approved yet, or its name does not match. Check the template in WhatsApp Manager.";
  if (code === 132000) return "The template was sent the wrong number of variables.";
  if (code === 131030) return "That number is not in the test recipient list. While the WhatsApp app is in development mode you can only message numbers you have added there.";
  if (code === 131026) return "That number cannot receive WhatsApp messages.";
  if (code === 131047) return "Meta needs an approved template to open a new conversation with this number.";
  if (code === 80007 || status === 429) return "WhatsApp rate limit reached. The remaining reminders will go on the next run.";
  return err?.message ? `WhatsApp API error ${code ?? status}: ${err.message}` : `WhatsApp API returned ${status}.`;
}

/**
 * The templates this app sends. These names must match what is submitted
 * for approval in WhatsApp Manager — Meta matches on name, not content.
 *
 * The body text is recorded here so the owner can copy it straight into the
 * submission form and so the variable order is documented in one place.
 */
export const WHATSAPP_TEMPLATES = {
  upcoming: {
    name: process.env.WHATSAPP_TEMPLATE_UPCOMING ?? "payment_due_reminder",
    body:
      "Hello {{1}}, this is a reminder from {{2}}. Invoice {{3}} for ₹{{4}} is due on {{5}}. " +
      "You can view your account statement here: {{6}}",
    variables: ["Customer name", "Your business name", "Invoice number", "Amount", "Due date", "Statement link"],
  },
  overdue: {
    name: process.env.WHATSAPP_TEMPLATE_OVERDUE ?? "payment_overdue_reminder",
    body:
      "Hello {{1}}, invoice {{3}} for ₹{{4}} from {{2}} was due on {{5}} and is now {{6}} days overdue. " +
      "Please arrange payment. Your statement: {{7}}",
    variables: ["Customer name", "Your business name", "Invoice number", "Amount", "Due date", "Days overdue", "Statement link"],
  },
} as const;
