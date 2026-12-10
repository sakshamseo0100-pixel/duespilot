"use client";

import { useEffect, useState } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { api } from "@/lib/api-client";

type Admin = {
  id: string; userId: string; userName: string; userEmail: string;
  roleId: "SUPER_ADMIN" | "SUPPORT_AGENT"; roleLabel: string; createdAt: string;
};

export default function AdminsPage() {
  const [admins, setAdmins] = useState<Admin[] | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"SUPER_ADMIN" | "SUPPORT_AGENT">("SUPPORT_AGENT");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const d = await api.get<{ admins: Admin[] }>("/api/admin/admins");
    setAdmins(d.admins);
  }

  useEffect(() => {
    void load();
  }, []);

  async function addAdmin() {
    setSaving(true);
    setError(null);
    try {
      await api.post("/api/admin/admins", { email, role });
      setAddOpen(false);
      setEmail("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add admin.");
    } finally {
      setSaving(false);
    }
  }

  async function revoke(userId: string) {
    if (!confirm("Revoke this admin's access?")) return;
    await api.post("/api/admin/admins/revoke", { userId });
    await load();
  }

  if (!admins) return <Loader2 className="mx-auto mt-20 h-6 w-6 animate-spin text-ink-soft" />;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy">Admins</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Only an existing Super Admin can add another — never self-service, never public.
          </p>
        </div>
        <Button size="sm" onClick={() => setAddOpen(true)}>
          <UserPlus className="h-4 w-4" /> Add admin
        </Button>
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Added</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 text-ink">{a.userName}</td>
                  <td className="px-4 py-3 text-ink-soft">{a.userEmail}</td>
                  <td className="px-4 py-3">
                    <Badge tone={a.roleId === "SUPER_ADMIN" ? "blue" : "neutral"}>{a.roleLabel}</Badge>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{new Date(a.createdAt).toLocaleDateString("en-IN")}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => void revoke(a.userId)} className="text-xs font-semibold text-error hover:underline">
                      Revoke
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add admin">
        <div className="space-y-4 p-5">
          <p className="text-xs text-ink-soft">
            The person must already have a regular DuesPilot account — this only promotes an existing user.
          </p>
          <label className="block text-xs font-semibold text-ink-soft">
            Email
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
              placeholder="person@duespilot.demo"
            />
          </label>
          <label className="block text-xs font-semibold text-ink-soft">
            Role
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as "SUPER_ADMIN" | "SUPPORT_AGENT")}
              className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
            >
              <option value="SUPPORT_AGENT">Support Agent — read-only + support sessions</option>
              <option value="SUPER_ADMIN">Super Admin — full control</option>
            </select>
          </label>
          {error && <p className="text-xs text-error">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={() => void addAdmin()} disabled={saving || !email.trim()}>
              {saving ? "Adding…" : "Add admin"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
