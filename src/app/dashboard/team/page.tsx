"use client";

import { useState } from "react";
import { Plus, Shield, Mail } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

type Role = "Owner" | "Finance Manager" | "Accounts Executive" | "Managed Services (DuesPilot)";

type Member = {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: "Active" | "Invited";
};

const ROLE_DESCRIPTIONS: Record<Role, string> = {
  Owner: "Full access, including billing and user management.",
  "Finance Manager": "Full access to invoices, reports, reminders and disputes.",
  "Accounts Executive": "Can manage invoices, record payments and run follow-ups.",
  "Managed Services (DuesPilot)": "Scoped access for DuesPilot's operations team, per your managed-service agreement.",
};

const initialTeam: Member[] = [
  { id: "u1", name: "Rohit Aggarwal", email: "rohit@shreeindustries.in", role: "Owner", status: "Active" },
  { id: "u2", name: "Priya Sharma", email: "priya@shreeindustries.in", role: "Finance Manager", status: "Active" },
  { id: "u3", name: "Vikas Gupta", email: "vikas@shreeindustries.in", role: "Accounts Executive", status: "Active" },
  { id: "u4", name: "DuesPilot Ops Team", email: "ops@duespilot.in", role: "Managed Services (DuesPilot)", status: "Invited" },
];

export default function TeamPage() {
  const [team, setTeam] = useState(initialTeam);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("Accounts Executive");

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex items-center justify-between">
          <h2 className="font-semibold text-ink">Team Members</h2>
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Invite User
          </Button>
        </CardHeader>
        <CardBody className="space-y-3">
          {team.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-light text-sm font-semibold text-blue">
                  {m.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
                </div>
                <div>
                  <p className="text-sm font-medium text-ink">{m.name}</p>
                  <p className="flex items-center gap-1 text-xs text-ink-soft">
                    <Mail className="h-3 w-3" /> {m.email}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="blue">
                  <Shield className="h-3 w-3" /> {m.role}
                </Badge>
                <Badge tone={m.status === "Active" ? "success" : "warning"}>{m.status}</Badge>
              </div>
            </div>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="font-semibold text-ink">Role Permissions</h2>
        </CardHeader>
        <CardBody className="space-y-3">
          {(Object.keys(ROLE_DESCRIPTIONS) as Role[]).map((r) => (
            <div key={r} className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 last:border-0 last:pb-0">
              <span className="text-sm font-medium text-ink">{r}</span>
              <span className="text-xs text-ink-soft">{ROLE_DESCRIPTIONS[r]}</span>
            </div>
          ))}
        </CardBody>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Invite User">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setTeam((t) => [...t, { id: `u${Date.now()}`, name, email, role, status: "Invited" }]);
            setOpen(false);
            setName("");
            setEmail("");
          }}
        >
          <label className="block text-sm">
            <span className="font-medium text-ink">Full name</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Email</span>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Role</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            >
              {(Object.keys(ROLE_DESCRIPTIONS) as Role[]).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" className="w-full">
            Send Invite
          </Button>
        </form>
      </Modal>
    </div>
  );
}
