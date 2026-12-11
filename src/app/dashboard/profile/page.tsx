"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Camera, KeyRound } from "lucide-react";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/api-client";
import { useSession, initials, ROLE_LABELS } from "@/components/dashboard/SessionContext";

type Profile = {
  name: string;
  email: string;
  phone: string | null;
  designation: string | null;
  avatarUrl: string | null;
  hasPassword: boolean;
};

export default function ProfilePage() {
  const session = useSession();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [designation, setDesignation] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function load() {
    api.get<Profile>("/api/profile").then((p) => {
      setProfile(p);
      setName(p.name);
      setPhone(p.phone ?? "");
      setDesignation(p.designation ?? "");
    });
  }
  useEffect(load, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await api.patch("/api/profile", { name, phone, designation });
      setSaved(true);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadAvatar(file: File) {
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      await api.upload("/api/profile/avatar", form);
      load();
      // Refresh so the topbar/sidebar avatar (read from the server session)
      // picks up the new image too, without a full navigation.
      window.location.reload();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "Could not upload image.");
    } finally {
      setUploading(false);
    }
  }

  if (!profile) {
    return (
      <div className="flex h-64 items-center justify-center text-ink-soft">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">My Profile</h1>
        <p className="mt-1 text-sm text-ink-soft">Manage your personal details and account security.</p>
      </div>

      <Card>
        <CardBody className="flex items-center gap-4">
          <div className="relative">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-blue text-xl font-semibold text-white">
              {profile.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                initials(profile.name)
              )}
            </div>
            <button
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface bg-blue text-white"
              aria-label="Change profile photo"
            >
              {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Camera className="h-3 w-3" />}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void uploadAvatar(f);
              }}
            />
          </div>
          <div>
            <p className="font-semibold text-ink">{profile.name}</p>
            <p className="text-sm text-ink-soft">{profile.email}</p>
            <p className="text-xs text-ink-soft">{ROLE_LABELS[session.role]}</p>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Account preferences</h2></CardHeader>
        <CardBody>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-ink">Full name</span>
              <input
                value={name}
                onChange={(e) => { setName(e.target.value); setSaved(false); }}
                className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-ink">Email</span>
              <input
                value={profile.email}
                disabled
                className="mt-1.5 w-full rounded-lg border border-border bg-bg px-3.5 py-2.5 text-sm text-ink-soft"
              />
              <span className="mt-1 block text-xs text-ink-soft">Your email is your login — contact support to change it.</span>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-ink">Phone</span>
              <input
                value={phone}
                onChange={(e) => { setPhone(e.target.value); setSaved(false); }}
                placeholder="e.g. +91 98765 43210"
                className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-ink">Designation</span>
              <input
                value={designation}
                onChange={(e) => { setDesignation(e.target.value); setSaved(false); }}
                placeholder="e.g. Accounts Manager"
                className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
              />
            </label>
            {error && <p className="text-sm text-error sm:col-span-2">{error}</p>}
            <div className="sm:col-span-2">
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save changes"}
              </Button>
              {saved && <span className="ml-3 text-xs text-success">Saved.</span>}
            </div>
          </form>
        </CardBody>
      </Card>

      <PasswordCard hasPassword={profile.hasPassword} />
    </div>
  );
}

function PasswordCard({ hasPassword }: { hasPassword: boolean }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation don't match.");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/api/profile/password", { currentPassword, newPassword });
      setDone(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-ink-soft" />
        <h2 className="font-semibold text-ink">{hasPassword ? "Change password" : "Set a password"}</h2>
      </CardHeader>
      <CardBody>
        {!hasPassword && (
          <p className="mb-3 text-xs text-ink-soft">
            Your account currently signs in with Google only. Set a password to also allow email/password login.
          </p>
        )}
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          {hasPassword && (
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-ink">Current password</span>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
              />
            </label>
          )}
          <label className="block text-sm">
            <span className="font-medium text-ink">New password</span>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Confirm new password</span>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
            />
          </label>
          {error && <p className="text-sm text-error sm:col-span-2">{error}</p>}
          <div className="sm:col-span-2">
            <Button type="submit" size="sm" disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : hasPassword ? "Update password" : "Set password"}
            </Button>
            {done && <span className="ml-3 text-xs text-success">Updated.</span>}
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
