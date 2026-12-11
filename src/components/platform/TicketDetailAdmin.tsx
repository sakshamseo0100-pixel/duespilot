"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Paperclip, Send, Lock } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api-client";
import {
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
  TICKET_STATUSES,
} from "@/lib/tickets";

type Ticket = {
  id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  priority: string;
  description: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  organizationId: string;
  organizationName: string;
  createdByName: string;
  createdByEmail: string;
  planKeyAtSubmission: string;
  assignedToAdminId: string | null;
};

type Message = {
  id: string;
  authorType: "CUSTOMER" | "ADMIN" | "SYSTEM";
  authorName: string | null;
  body: string;
  internal: boolean;
  createdAt: string;
};

type Attachment = { id: string; fileName: string; fileUrl: string };
type AdminOption = { id: string; userName: string; userEmail: string };

const STATUS_TONE: Record<string, "neutral" | "warning" | "blue" | "success"> = {
  OPEN: "warning",
  IN_PROGRESS: "blue",
  WAITING_FOR_CUSTOMER: "warning",
  RESOLVED: "success",
  CLOSED: "neutral",
};

export function TicketDetailAdmin({ ticketId }: { ticketId: string }) {
  const [data, setData] = useState<{ ticket: Ticket; messages: Message[]; attachments: Attachment[] } | null>(null);
  const [admins, setAdmins] = useState<AdminOption[]>([]);
  const [reply, setReply] = useState("");
  const [internal, setInternal] = useState(false);
  const [sending, setSending] = useState(false);
  const [updating, setUpdating] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  function load() {
    api
      .get<{ ticket: Ticket; messages: Message[]; attachments: Attachment[] }>(`/api/admin/tickets/${ticketId}`)
      .then(setData)
      .catch(() => setData(null));
  }
  useEffect(load, [ticketId]);
  useEffect(() => {
    api.get<{ admins: AdminOption[] }>("/api/admin/admins").then((d) => setAdmins(d.admins)).catch(() => {});
  }, []);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "nearest" });
  }, [data?.messages.length]);

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!reply.trim() || sending) return;
    setSending(true);
    try {
      await api.post(`/api/admin/tickets/${ticketId}/messages`, { message: reply.trim(), internal });
      setReply("");
      load();
    } finally {
      setSending(false);
    }
  }

  async function changeStatus(status: string) {
    setUpdating(true);
    try {
      await api.patch(`/api/admin/tickets/${ticketId}`, { status });
      load();
    } finally {
      setUpdating(false);
    }
  }

  async function changeAssignee(assignedToAdminId: string) {
    setUpdating(true);
    try {
      await api.patch(`/api/admin/tickets/${ticketId}`, { assignedToAdminId: assignedToAdminId || null });
      load();
    } finally {
      setUpdating(false);
    }
  }

  if (!data) {
    return (
      <div className="flex h-64 items-center justify-center text-ink-soft">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const { ticket, messages, attachments } = data;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Link href="/admin/tickets" className="flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Back to Support Tickets
        </Link>

        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">{ticket.ticketNumber}</p>
              <h1 className="text-lg font-bold text-navy">{ticket.subject}</h1>
            </div>
            <Badge tone={STATUS_TONE[ticket.status] ?? "neutral"}>{TICKET_STATUS_LABELS[ticket.status]}</Badge>
          </CardHeader>
          <CardBody>
            <p className="whitespace-pre-wrap text-sm text-ink">{ticket.description}</p>
            {attachments.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {attachments.map((a) => (
                  <a
                    key={a.id}
                    href={a.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 rounded-md border border-border bg-bg px-2.5 py-1 text-xs text-ink-soft hover:text-ink"
                  >
                    <Paperclip className="h-3 w-3" /> {a.fileName}
                  </a>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader><h2 className="font-semibold text-ink">Conversation</h2></CardHeader>
          <CardBody className="space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={m.authorType === "SYSTEM" ? "flex justify-center" : m.authorType === "ADMIN" ? "flex justify-end" : "flex justify-start"}
              >
                {m.authorType === "SYSTEM" ? (
                  <p className="rounded-full bg-bg px-3 py-1 text-xs text-ink-soft">{m.body}</p>
                ) : (
                  <div
                    className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm ${
                      m.internal
                        ? "border border-dashed border-warning/40 bg-amber-50 text-ink"
                        : m.authorType === "ADMIN"
                          ? "bg-blue text-white"
                          : "bg-bg text-ink"
                    }`}
                  >
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold opacity-80">
                      {m.internal && <Lock className="h-3 w-3" />}
                      {m.authorName}
                      {m.internal && " · internal note"}
                    </p>
                    <p className="whitespace-pre-wrap">{m.body}</p>
                    <p className="mt-1 text-[11px] opacity-70">{new Date(m.createdAt).toLocaleString("en-IN")}</p>
                  </div>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </CardBody>
          <div className="border-t border-border p-4">
            <form onSubmit={sendReply} className="space-y-2">
              <textarea
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                rows={3}
                placeholder={internal ? "Internal note (not visible to the customer)…" : "Reply to the customer…"}
                className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
              />
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs text-ink-soft">
                  <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
                  Internal note (team only)
                </label>
                <Button type="submit" size="sm" disabled={sending || !reply.trim()}>
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Send className="h-4 w-4" /> {internal ? "Add note" : "Reply"}</>}
                </Button>
              </div>
            </form>
          </div>
        </Card>
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader><h2 className="font-semibold text-ink">Details</h2></CardHeader>
          <CardBody className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-ink-soft">Business</p>
              <Link href={`/admin/businesses/${ticket.organizationId}`} className="font-medium text-blue hover:underline">
                {ticket.organizationName}
              </Link>
            </div>
            <div>
              <p className="text-xs text-ink-soft">Raised by</p>
              <p className="text-ink">{ticket.createdByName}</p>
              <p className="text-xs text-ink-soft">{ticket.createdByEmail}</p>
            </div>
            <div>
              <p className="text-xs text-ink-soft">Plan at submission</p>
              <p className="text-ink">{ticket.planKeyAtSubmission}</p>
            </div>
            <div>
              <p className="text-xs text-ink-soft">Category</p>
              <p className="text-ink">{TICKET_CATEGORY_LABELS[ticket.category]}</p>
            </div>
            <div>
              <p className="text-xs text-ink-soft">Priority</p>
              <p className="text-ink">{TICKET_PRIORITY_LABELS[ticket.priority]}</p>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader><h2 className="font-semibold text-ink">Manage</h2></CardHeader>
          <CardBody className="space-y-3">
            <label className="block text-sm">
              <span className="font-medium text-ink">Status</span>
              <select
                value={ticket.status}
                disabled={updating}
                onChange={(e) => changeStatus(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
              >
                {TICKET_STATUSES.map((s) => (
                  <option key={s} value={s}>{TICKET_STATUS_LABELS[s]}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-ink">Assigned to</span>
              <select
                value={ticket.assignedToAdminId ?? ""}
                disabled={updating}
                onChange={(e) => changeAssignee(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
              >
                <option value="">Unassigned</option>
                {admins.map((a) => (
                  <option key={a.id} value={a.id}>{a.userName}</option>
                ))}
              </select>
            </label>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
