"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Paperclip, Send } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api-client";
import {
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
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
};

type Message = {
  id: string;
  authorType: "CUSTOMER" | "ADMIN" | "SYSTEM";
  authorName: string | null;
  body: string;
  createdAt: string;
};

type Attachment = { id: string; fileName: string; fileUrl: string };

const STATUS_TONE: Record<string, "neutral" | "warning" | "blue" | "success"> = {
  OPEN: "warning",
  IN_PROGRESS: "blue",
  WAITING_FOR_CUSTOMER: "warning",
  RESOLVED: "success",
  CLOSED: "neutral",
};

export default function TicketDetailPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<{ ticket: Ticket; messages: Message[]; attachments: Attachment[] } | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  function load() {
    api
      .get<{ ticket: Ticket; messages: Message[]; attachments: Attachment[] }>(`/api/support/tickets/${params.id}`)
      .then(setData)
      .catch(() => setData(null));
  }
  useEffect(load, [params.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "nearest" });
  }, [data?.messages.length]);

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!reply.trim() || sending) return;
    setSending(true);
    try {
      await api.post(`/api/support/tickets/${params.id}/messages`, { message: reply.trim() });
      setReply("");
      load();
    } finally {
      setSending(false);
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
    <div className="max-w-2xl space-y-4">
      <Link href="/dashboard/support" className="flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Back to Help & Support
      </Link>

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">{ticket.ticketNumber}</p>
            <h1 className="text-lg font-bold text-ink">{ticket.subject}</h1>
          </div>
          <Badge tone={STATUS_TONE[ticket.status] ?? "neutral"}>{TICKET_STATUS_LABELS[ticket.status]}</Badge>
        </CardHeader>
        <CardBody>
          <div className="flex flex-wrap gap-4 text-xs text-ink-soft">
            <span>Category: <span className="text-ink">{TICKET_CATEGORY_LABELS[ticket.category]}</span></span>
            <span>Priority: <span className="text-ink">{TICKET_PRIORITY_LABELS[ticket.priority]}</span></span>
            <span>Raised: <span className="text-ink">{new Date(ticket.createdAt).toLocaleString("en-IN")}</span></span>
          </div>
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
            <div key={m.id} className={m.authorType === "ADMIN" ? "flex justify-start" : m.authorType === "SYSTEM" ? "flex justify-center" : "flex justify-end"}>
              {m.authorType === "SYSTEM" ? (
                <p className="rounded-full bg-bg px-3 py-1 text-xs text-ink-soft">{m.body}</p>
              ) : (
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm ${
                    m.authorType === "ADMIN" ? "bg-bg text-ink" : "bg-blue text-white"
                  }`}
                >
                  <p className="mb-1 text-xs font-semibold opacity-80">{m.authorName}</p>
                  <p className="whitespace-pre-wrap">{m.body}</p>
                  <p className="mt-1 text-[11px] opacity-70">{new Date(m.createdAt).toLocaleString("en-IN")}</p>
                </div>
              )}
            </div>
          ))}
          <div ref={bottomRef} />
        </CardBody>
        {ticket.status !== "CLOSED" && (
          <div className="border-t border-border p-4">
            <form onSubmit={sendReply} className="flex gap-2">
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Add more information…"
                className="flex-1 rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
              />
              <Button type="submit" size="sm" disabled={sending || !reply.trim()}>
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </form>
          </div>
        )}
      </Card>
    </div>
  );
}
