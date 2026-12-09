// Transactional email via Resend's HTTP API — kept dependency-light like
// the rest of this codebase (plain fetch, no SDK).
//
// SETUP:
//   1. Sign up at https://resend.com (free tier).
//   2. Dashboard > API Keys > Create API Key, then set RESEND_API_KEY.
//   3. Until you verify your own sending domain in Resend, you can only
//      send FROM the shared "onboarding@resend.dev" address, and only TO
//      the email address your Resend account itself is registered with.
//      That's enough for owner-facing alerts; once a domain is verified,
//      update DEFAULT_FROM below and you can send to anyone.

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

const DEFAULT_FROM = process.env.EMAIL_FROM ?? "DuesPilot <onboarding@resend.dev>";

// Fire-and-forget alert to the platform owner whenever a new business signs
// up — the owner currently has to remember to check the Platform admin page
// to find out. Never throws: a failed alert must never break signup itself.
export async function sendSignupAlert(info: {
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  via: "Email/Password" | "Google";
}): Promise<void> {
  const alertTo = process.env.OWNER_ALERT_EMAIL;
  if (!alertTo || !emailConfigured()) return;

  const result = await sendEmail({
    to: alertTo,
    subject: `New DuesPilot signup: ${info.businessName}`,
    html: `
      <div style="font-family: sans-serif; font-size: 14px; color: #10243a;">
        <p>A new business just signed up for DuesPilot.</p>
        <table style="border-collapse: collapse;">
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Business</td><td><strong>${escapeHtml(info.businessName)}</strong></td></tr>
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Owner</td><td>${escapeHtml(info.ownerName)}</td></tr>
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Email</td><td>${escapeHtml(info.ownerEmail)}</td></tr>
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Signed up via</td><td>${info.via}</td></tr>
        </table>
        <p style="margin-top: 16px; color: #52627a;">See full details on the Platform admin dashboard.</p>
      </div>
    `,
  });

  if (!result.ok) {
    console.error("[email] signup alert failed to send:", result.error);
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  from?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!emailConfigured()) {
    return { ok: false, error: "RESEND_API_KEY is not set." };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: params.from ?? DEFAULT_FROM,
        to: [params.to],
        subject: params.subject,
        html: params.html,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { ok: false, error: `Resend API returned ${res.status}: ${body}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Unknown email send error" };
  }
}
