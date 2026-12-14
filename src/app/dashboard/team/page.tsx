"use client";

import { useEffect, useState } from "react";
import { Plus, Shield, Mail, Loader2, Send, Trash2 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { api, ApiError, type TeamUserRow } from "@/lib/api-client";
import { useSession, ROLE_LABELS, initials } from "@/components/dashboard/SessionContext";

const ROLE_DESCRIPTIONS: Record<string, string> = {
  OWNER: "Full access, including billing, security settings and user management.",
  ADMIN: "Full access to invoices, reports, reminders, disputes and team management.",
  FINANCE_MANAGER: "Full access to invoices, reports, reminders and disputes. Cannot manage team members.",
  ACCOUNTS_EXECUTIVE: "Can manage invoices, record payments and run follow-ups.",
  READ_ONLY: "View-only access to all data. Cannot create, edit or record anything.",
};

type InviteResult = {
  email: string;
  moved: boolean;
  temporaryPassword: string | null;
  emailSent: boolean;
  emailError: string | null;
};

const CAN_MANAGE = ["OWNER", "ADMIN"];

export default function TeamPage() {
  const session = useSession();
  const canManage = CAN_MANAGE.includes(session.role);
  const [team, setTeam] = useState<TeamUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("ACCOUNTS_EXECUTIVE");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [emailConnected, setEmailConnected] = useState<boolean | null>(null);
  const [lastInvite, setLastInvite] = useState<InviteResult | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [removedNotice, setRemovedNotice] = useState<string | null>(null);
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null);
  const [roleUpdateError, setRoleUpdateError] = useState<string | null>(null);

  function load() {
    setLoading(true);
    api.get<{ users: TeamUserRow[] }>("/api/team").then((d) => setTeam(d.users)).finally(() => setLoading(false));
  }
  useEffect(() => {
    api.get<{ users: TeamUserRow[] }>("/api/team").then((d) => { setTeam(d.users); setLoading(false); });
    api.get<{ email: boolean }>("/api/org/integrations").then((i) => setEmailConnected(i.email)).catch(() => setEmailConnected(false));
  }, []);

  async function toggleActive(user: TeamUserRow) {
    try {
      await api.patch(`/api/team/${user.id}`, { active: !user.active });
      load();
    } catch {
      /* no-op; list stays as-is */
    }
  }

  async function updateRole(user: TeamUserRow, role: string) {
    if (role === user.role) return;
    setUpdatingRoleId(user.id);
    setRoleUpdateError(null);
    try {
      await api.patch(`/api/team/${user.id}`, { role });
      load();
    } catch (err) {
      setRoleUpdateError(err instanceof ApiError ? err.message : "Could not change this person's role.");
    } finally {
      setUpdatingRoleId(null);
    }
  }

  async function resendInvite(user: TeamUserRow) {
    setResendingId(user.id);
    setResendError(null);
    try {
      const result = await api.post<InviteResult>(`/api/team/${user.id}/resend-invite`, {});
      setLastInvite(result);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setResendError(err instanceof ApiError ? err.message : "Could not resend invite.");
    } finally {
      setResendingId(null);
    }
  }

  async function removeUser(user: TeamUserRow) {
    setRemovingId(user.id);
    setResendError(null);
    try {
      const res = await api.delete<{ ok: boolean; releasedEmail: string }>(`/api/team/${user.id}`);
      setRemovedNotice(`${user.name} removed. ${res.releasedEmail} can be invited again.`);
      setConfirmRemoveId(null);
      load();
    } catch (err) {
      setResendError(err instanceof ApiError ? err.message : "Could not remove user.");
    } finally {
      setRemovingId(null);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    try {
      const result = await api.post<InviteResult>("/api/team", { name, email, role });
      setLastInvite(result);
      setOpen(false);
      setName("");
      setEmail("");
      load();
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fields ?? {});
        // Surface the specific reason in the banner too — "Please fix the
        // highlighted fields" alone was leaving people guessing.
        const detail = err.fields ? Object.values(err.fields)[0] : undefined;
        setError(detail ?? err.message);
      } else {
        setError("Could not invite user.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {lastInvite && (
        <Card className="border-blue-light bg-blue-light/40 p-4 text-sm">
          <p className="font-semibold text-ink">
            {lastInvite.moved ? `${lastInvite.email} added to your team` : (lastInvite.emailSent ? `Invite email sent to ${lastInvite.email}` : `Account ready for ${lastInvite.email}`)}
          </p>
          <p className="mt-1 text-ink-soft">
            {lastInvite.moved ? (
              "They already had a DuesPilot account (from a trial sign-up elsewhere) — it's been added straight into your team with their existing login, so there's no new password to share."
            ) : (
              <>
                {lastInvite.emailSent
                  ? "They've been emailed a sign-in link and a temporary password. In case it lands in spam, the same password is: "
                  : `The invite email could not be sent (${lastInvite.emailError ?? "unknown reason"}), so share this temporary password with them directly: `}
                <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-xs">{lastInvite.temporaryPassword}</code>
              </>
            )}
          </p>
        </Card>
      )}

      <Card>
        <CardHeader className="flex items-center justify-between">
          <h2 className="font-semibold text-ink">Team Members</h2>
          {canManage && (
            <Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Invite User</Button>
          )}
        </CardHeader>
        <CardBody className="space-y-3">
          {resendError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{resendError}</p>}
          {roleUpdateError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{roleUpdateError}</p>}
          {removedNotice && <p className="rounded-lg bg-blue-light/40 px-3 py-2 text-sm text-ink">{removedNotice}</p>}
          {loading && <Loader2 className="mx-auto h-5 w-5 animate-spin text-ink-soft" />}
          {!loading && team.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-light text-sm font-semibold text-blue">
                  {initials(m.name)}
                </div>
                <div>
                  <p className="text-sm font-medium text-ink">{m.name}</p>
                  <p className="flex items-center gap-1 text-xs text-ink-soft"><Mail className="h-3 w-3" /> {m.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {canManage && m.id !== session.id ? (
                  <label className="relative inline-flex items-center">
                    <Shield className="pointer-events-none absolute left-2 h-3 w-3 text-blue" />
                    <select
                      value={m.role}
                      disabled={updatingRoleId === m.id}
                      onChange={(e) => void updateRole(m, e.target.value)}
                      title="Change this person's role"
                      className="appearance-none rounded-full border border-blue-light bg-blue-light py-1 pl-7 pr-6 text-xs font-medium text-blue outline-none disabled:opacity-60"
                    >
                      {Object.keys(ROLE_DESCRIPTIONS).map((r) => (
                        <option key={r} value={r}>{ROLE_LABELS[r as keyof typeof ROLE_LABELS]}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <Badge tone="blue"><Shield className="h-3 w-3" /> {ROLE_LABELS[m.role]}</Badge>
                )}
                {canManage && m.id !== session.id && m.active && (
                  <button
                    type="button"
                    onClick={() => resendInvite(m)}
                    disabled={resendingId === m.id}
                    title="Issue a new temporary password and email the invite again"
                    className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-ink hover:bg-bg disabled:opacity-60"
                  >
                    {resendingId === m.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />} Resend invite
                  </button>
                )}
                {canManage && m.id !== session.id ? (
                  <button onClick={() => toggleActive(m)}>
                    <Badge tone={m.active ? "success" : "neutral"}>{m.active ? "Active" : "Deactivated"}</Badge>
                  </button>
                ) : (
                  <Badge tone={m.active ? "success" : "neutral"}>{m.active ? "Active" : "Deactivated"}</Badge>
                )}
                {canManage && m.id !== session.id && (
                  confirmRemoveId === m.id ? (
                    <span className="inline-flex items-center gap-1 text-xs">
                      <span className="text-ink-soft">Remove {m.name}?</span>
                      <button
                        type="button"
                        onClick={() => removeUser(m)}
                        disabled={removingId === m.id}
                        className="rounded-md bg-red-600 px-2 py-1 font-medium text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        {removingId === m.id ? <Loader2 className="h-3 w-3 animate-spin" /> : "Yes, remove"}
                      </button>
                      <button type="button" onClick={() => setConfirmRemoveId(null)} className="rounded-md border border-border px-2 py-1 text-ink hover:bg-bg">
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveId(m.id)}
                      title="Remove from this organisation (frees their email to be invited again)"
                      className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  )
                )}
              </div>
            </div>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Role Permissions</h2></CardHeader>
        <CardBody className="space-y-3">
          {Object.entries(ROLE_DESCRIPTIONS).map(([r, desc]) => (
            <div key={r} className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 last:border-0 last:pb-0">
              <span className="text-sm font-medium text-ink">{ROLE_LABELS[r as keyof typeof ROLE_LABELS]}</span>
              <span className="text-xs text-ink-soft">{desc}</span>
            </div>
          ))}
        </CardBody>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Invite User">
        <form className="space-y-4" onSubmit={submit}>
          <label className="block text-sm">
            <span className="font-medium text-ink">Full name</span>
            <input required value={name} onChange={(e) => setName(e.target.value)}
              className={`mt-1.5 w-full rounded-lg border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue/20 ${fieldErrors.name ? "border-red-400 focus:border-red-400" : "border-border focus:border-blue"}`} />
            {fieldErrors.name && <span className="mt-1 block text-xs text-red-600">{fieldErrors.name}</span>}
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Email</span>
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              className={`mt-1.5 w-full rounded-lg border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue/20 ${fieldErrors.email ? "border-red-400 focus:border-red-400" : "border-border focus:border-blue"}`} />
            {fieldErrors.email && <span className="mt-1 block text-xs text-red-600">{fieldErrors.email}</span>}
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Role</span>
            <select value={role} onChange={(e) => setRole(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20">
              {Object.keys(ROLE_DESCRIPTIONS).map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r as keyof typeof ROLE_LABELS]}</option>
              ))}
            </select>
          </label>
          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
              {fieldErrors.email?.includes("already exists") && (
                <span className="mt-1 block text-xs text-red-600">
                  If they&rsquo;re already on your team, close this and use <strong>Resend invite</strong> next to their name instead.
                </span>
              )}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : emailConnected ? "Send Invite" : "Create Account"}
          </Button>
          <p className="text-xs text-ink-soft">
            {emailConnected
              ? "Creates their account and emails them a sign-in link with a temporary password. You'll also see the password once, in case the email doesn't arrive."
              : "No email provider is configured, so this creates the account immediately with a temporary password shown to you once — it does not send an invite email."}
          </p>
        </form>
      </Modal>
    </div>
  );
}
