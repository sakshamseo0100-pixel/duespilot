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
//
// A business's customer-facing emails (reminders, statements) cannot
// literally be sent "from" the address that business signed up with —
// mailbox providers (Gmail, Outlook, ...) reject or spam-flag mail whose
// From: domain they don't control, specifically to stop that kind of
// spoofing, and we have no credential that would let us send through their
// mailbox on their behalf. What actually gets the practical result the
// business wants — their customer able to reply straight to them — is a
// Reply-To header: the From: line keeps our verified sending address, but
// the business's own name is shown as the sender, and a reply goes to the
// business's own inbox instead of ours. See `replyTo` below and
// getOrgOwnerEmail(), used by reminder-engine.ts and ledger-share.ts.

import { db } from "@/db";
import { users } from "@/db/schema";
import { and, eq, asc } from "drizzle-orm";

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

const DEFAULT_FROM = process.env.EMAIL_FROM ?? "DuesPilot <onboarding@resend.dev>";

/** Swap in a custom display name ahead of the configured sending address,
 *  e.g. fromWithName("Shree Bharat Industries") -> "Shree Bharat Industries <onboarding@resend.dev>".
 *  Keeps the actual address (and its domain reputation/verification)
 *  unchanged — only the name a recipient sees is business-specific. */
export function fromWithName(displayName: string): string {
  const match = DEFAULT_FROM.match(/<([^>]+)>/);
  const address = match ? match[1] : DEFAULT_FROM;
  return `${displayName} <${address}>`;
}

/** The email address of an organization's longest-standing active Owner —
 *  in practice, the address the business signed up with. Used as Reply-To
 *  on customer-facing email so a reply reaches the business directly. Null
 *  if the org somehow has no active Owner (shouldn't normally happen). */
export async function getOrgOwnerEmail(organizationId: string): Promise<string | null> {
  const [owner] = await db
    .select({ email: users.email })
    .from(users)
    .where(and(eq(users.organizationId, organizationId), eq(users.role, "OWNER"), eq(users.active, true)))
    .orderBy(asc(users.createdAt))
    .limit(1);
  return owner?.email ?? null;
}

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

// Fire-and-forget alert to the DuesPilot support team whenever a customer
// raises a support ticket. Sent to a configurable address, never a
// hardcoded personal one — see SUPPORT_TICKET_EMAIL in docs/DEPLOYMENT.md.
// Falls back to OWNER_ALERT_EMAIL (already used for signup alerts) if no
// dedicated support address has been configured, so this never silently
// does nothing just because one env var was missed. Never throws: a failed
// alert must never break ticket creation itself — the ticket is saved
// either way (see the route, which records emailSent accordingly).
export async function sendSupportTicketAlert(info: {
  ticketNumber: string;
  businessName: string;
  userName: string;
  userEmail: string;
  planName: string;
  category: string;
  priority: string;
  subject: string;
  description: string;
  adminTicketUrl: string;
}): Promise<{ ok: boolean; error?: string }> {
  const alertTo = process.env.SUPPORT_TICKET_EMAIL || process.env.OWNER_ALERT_EMAIL;
  if (!alertTo) {
    return { ok: false, error: "No SUPPORT_TICKET_EMAIL (or OWNER_ALERT_EMAIL) configured." };
  }
  if (!emailConfigured()) {
    return { ok: false, error: "RESEND_API_KEY is not set." };
  }

  return sendEmail({
    to: alertTo,
    subject: `New Support Ticket — ${info.ticketNumber} — ${info.subject}`,
    html: `
      <div style="font-family: sans-serif; font-size: 14px; color: #10243a;">
        <p>A new support ticket was raised on DuesPilot.</p>
        <table style="border-collapse: collapse;">
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Ticket ID</td><td><strong>${escapeHtml(info.ticketNumber)}</strong></td></tr>
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Business</td><td>${escapeHtml(info.businessName)}</td></tr>
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Raised by</td><td>${escapeHtml(info.userName)}</td></tr>
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Registered email</td><td>${escapeHtml(info.userEmail)}</td></tr>
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Subscription plan</td><td>${escapeHtml(info.planName)}</td></tr>
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Category</td><td>${escapeHtml(info.category)}</td></tr>
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Priority</td><td>${escapeHtml(info.priority)}</td></tr>
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Submitted</td><td>${new Date().toLocaleString("en-IN")}</td></tr>
        </table>
        <p style="margin-top: 12px; color: #52627a;">Description:</p>
        <p style="white-space: pre-wrap;">${escapeHtml(info.description)}</p>
        <p style="margin-top: 16px;">
          <a href="${info.adminTicketUrl}" style="color: #2563eb;">Open this ticket in the Super Admin panel &rarr;</a>
        </p>
      </div>
    `,
  });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Team invite: the account already exists with a temporary password by the
// time this runs (see /api/team POST). This just tells the person how to
// get in. Returns the send result so the route can fall back to showing the
// temporary password to the inviter when delivery fails (e.g. Resend free
// tier can only deliver to the account's own verified address).
export async function sendTeamInviteEmail(info: {
  to: string;
  inviteeName: string;
  inviterName: string;
  orgName: string;
  roleLabel: string;
  temporaryPassword: string;
  loginUrl: string;
}): Promise<{ ok: boolean; error?: string }> {
  return sendEmail({
    to: info.to,
    subject: `${info.inviterName} invited you to ${info.orgName} on DuesPilot`,
    html: `
      <div style="font-family: sans-serif; font-size: 14px; color: #10243a; max-width: 480px;">
        <p>Hi ${escapeHtml(info.inviteeName)},</p>
        <p>${escapeHtml(info.inviterName)} has added you to <strong>${escapeHtml(info.orgName)}</strong> on DuesPilot as <strong>${escapeHtml(info.roleLabel)}</strong>.</p>
        <table style="border-collapse: collapse; margin: 12px 0;">
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Login email</td><td><strong>${escapeHtml(info.to)}</strong></td></tr>
          <tr><td style="padding: 4px 12px 4px 0; color: #52627a;">Temporary password</td><td><code style="background: #f1f4f8; padding: 2px 6px; border-radius: 4px;">${escapeHtml(info.temporaryPassword)}</code></td></tr>
        </table>
        <p><a href="${info.loginUrl}" style="display: inline-block; background: #1d4ed8; color: #fff; text-decoration: none; padding: 9px 14px; border-radius: 8px; font-weight: 600;">Sign in to DuesPilot</a></p>
        <p style="color: #52627a; font-size: 13px;">Please change this password from My Profile after your first login. If you weren't expecting this, you can ignore this email.</p>
      </div>
    `,
  });
}

export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  from?: string;
  /** Where a reply should land. See the file header — this is how a
   *  customer's reply reaches the business itself, not us. */
  replyTo?: string;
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
        ...(params.replyTo ? { reply_to: params.replyTo } : {}),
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
