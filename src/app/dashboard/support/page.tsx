"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, LifeBuoy, Plus, Paperclip, ChevronRight, HelpCircle, Compass } from "lucide-react";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { api, ApiError } from "@/lib/api-client";
import {
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
} from "@/lib/tickets";
import { useOnboarding } from "@/components/dashboard/onboarding/OnboardingContext";

type TicketListItem = {
  id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};

const STATUS_TONE: Record<string, "neutral" | "warning" | "blue" | "success"> = {
  OPEN: "warning",
  IN_PROGRESS: "blue",
  WAITING_FOR_CUSTOMER: "warning",
  RESOLVED: "success",
  CLOSED: "neutral",
};

const FAQS = [
  {
    q: "Why isn't an email reminder reaching my customer?",
    a: "Until a verified sending domain is configured for your account, automated reminders can only be delivered to the email address your own DuesPilot account is registered with. Raise a ticket under \"Technical Issue\" if you need this enabled.",
  },
  {
    q: "How do I upload a bulk invoice file?",
    a: "Go to Invoices → Upload, and use the provided CSV/Excel template. Rows are validated individually, so a problem in one row won't block the rest of the file.",
  },
  {
    q: "How do partial payments get allocated to invoices?",
    a: "On the Reconciliation page, record the payment and either use Auto-allocate (oldest invoice first) or manually split it across specific invoices.",
  },
  {
    q: "How do I upgrade my plan?",
    a: "Go to Upgrade Plan in the sidebar (or Settings → Plan & Billing) to see your usage and available plans. Upgrading currently goes through our team — use Upgrade Plan to get in touch.",
  },
];

export default function SupportCentrePage() {
  const [tickets, setTickets] = useState<TicketListItem[] | null>(null);
  const [raiseOpen, setRaiseOpen] = useState(false);
  const { status: tourStatus, timesCompleted, restartTour, disabled: tourDisabled } = useOnboarding();

  function load() {
    api.get<TicketListItem[]>("/api/support/tickets").then(setTickets).catch(() => setTickets([]));
  }
  useEffect(load, []);

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-ink">
            <LifeBuoy className="h-5 w-5 text-blue" /> Help Centre
          </h1>
          <p className="mt-1 text-sm text-ink-soft">Find answers, or raise a ticket and our team will get back to you by email.</p>
        </div>
        <Button size="sm" onClick={() => setRaiseOpen(true)}>
          <Plus className="h-4 w-4" /> Raise a Support Ticket
        </Button>
      </div>

      {!tourDisabled && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-blue/20 bg-blue-light/40 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue text-white">
              <Compass className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">Take a Product Tour</p>
              <p className="text-xs text-ink-soft">
                {tourStatus === "COMPLETED"
                  ? `A guided walkthrough of DuesPilot — you've completed it ${timesCompleted} time${timesCompleted === 1 ? "" : "s"}.`
                  : tourStatus === "SKIPPED"
                    ? "You skipped this earlier — replay it any time."
                    : "A quick, guided walkthrough of the dashboard and what each feature does."}
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={restartTour}>
            {tourStatus === "NOT_STARTED" ? "Start Tour" : "Restart Tour"}
          </Button>
        </Card>
      )}

      <Card>
        <CardHeader className="flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-ink-soft" />
          <h2 className="font-semibold text-ink">Frequently Asked Questions</h2>
        </CardHeader>
        <CardBody className="divide-y divide-border">
          {FAQS.map((f) => (
            <details key={f.q} className="group py-3 first:pt-0 last:pb-0">
              <summary className="cursor-pointer list-none text-sm font-medium text-ink marker:content-none">
                {f.q}
              </summary>
              <p className="mt-1.5 text-sm text-ink-soft">{f.a}</p>
            </details>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="font-semibold text-ink">My Support Tickets</h2>
        </CardHeader>
        {!tickets ? (
          <CardBody className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-ink-soft" />
          </CardBody>
        ) : tickets.length === 0 ? (
          <CardBody>
            <p className="text-sm text-ink-soft">You haven&rsquo;t raised any support tickets yet.</p>
          </CardBody>
        ) : (
          <div className="divide-y divide-border">
            {tickets.map((t) => (
              <Link
                key={t.id}
                href={`/dashboard/support/tickets/${t.id}`}
                className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-bg"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium text-ink">
                    <span className="text-ink-soft">{t.ticketNumber}</span>
                    <span className="truncate">{t.subject}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {TICKET_CATEGORY_LABELS[t.category]} &middot; {TICKET_PRIORITY_LABELS[t.priority]} priority &middot; Updated{" "}
                    {new Date(t.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge tone={STATUS_TONE[t.status] ?? "neutral"}>{TICKET_STATUS_LABELS[t.status]}</Badge>
                  <ChevronRight className="h-4 w-4 text-ink-soft" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>

      <RaiseTicketModal
        open={raiseOpen}
        onClose={() => setRaiseOpen(false)}
        onCreated={() => {
          setRaiseOpen(false);
          load();
        }}
      />
    </div>
  );
}

function RaiseTicketModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (ticketNumber: string) => void;
}) {
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState("MEDIUM");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ ticketNumber: string; emailSent: boolean } | null>(null);

  function reset() {
    setSubject("");
    setCategory("");
    setPriority("MEDIUM");
    setDescription("");
    setFile(null);
    setFields({});
    setError(null);
    setSuccess(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return; // guards against a double-click/double-submit
    setSubmitting(true);
    setError(null);
    setFields({});
    try {
      const form = new FormData();
      form.append("subject", subject);
      form.append("category", category);
      form.append("priority", priority);
      form.append("description", description);
      if (file) form.append("attachment", file);

      const result = await api.upload<{ ticketNumber: string; emailSent: boolean }>("/api/support/tickets", form);
      setSuccess(result);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fields) setFields(err.fields);
      } else {
        setError("Could not submit ticket.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        onClose();
        if (success) {
          onCreated(success.ticketNumber);
          reset();
        }
      }}
      title={success ? "Ticket submitted" : "Raise a Support Ticket"}
    >
      {success ? (
        <div className="space-y-3 text-center">
          <p className="text-sm text-ink">
            Your ticket <strong className="text-ink">{success.ticketNumber}</strong> has been submitted. Our team
            will get back to you by email.
          </p>
          {!success.emailSent && (
            <p className="text-xs text-warning">
              Your ticket is saved, but we couldn&rsquo;t send the email alert to our team right now — they&rsquo;ll
              still see it from the support queue.
            </p>
          )}
          <Button
            size="sm"
            onClick={() => {
              onClose();
              onCreated(success.ticketNumber);
              reset();
            }}
          >
            Done
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm">
            <span className="font-medium text-ink">Subject</span>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Short description of the issue"
              className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
            />
            {fields.subject && <span className="mt-1 block text-xs text-error">{fields.subject}</span>}
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium text-ink">Issue Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
              >
                <option value="">Select a category…</option>
                {Object.entries(TICKET_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
              {fields.category && <span className="mt-1 block text-xs text-error">{fields.category}</span>}
            </label>
            <label className="block text-sm">
              <span className="font-medium text-ink">Priority</span>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
              >
                {Object.entries(TICKET_PRIORITY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-sm">
            <span className="font-medium text-ink">Description</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              placeholder="What happened, and what did you expect instead?"
              className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
            />
            {fields.description && <span className="mt-1 block text-xs text-error">{fields.description}</span>}
          </label>

          <label className="block text-sm">
            <span className="font-medium text-ink">Attachment (optional)</span>
            <div className="mt-1.5 flex items-center gap-2">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-surface px-3.5 py-2.5 text-sm text-ink-soft hover:border-blue/40">
                <Paperclip className="h-4 w-4" />
                {file ? file.name : "Attach a screenshot, PDF or document"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
            <span className="mt-1 block text-xs text-ink-soft">JPG, PNG, WEBP, HEIC or PDF, up to 10 MB.</span>
            {fields.attachment && <span className="mt-1 block text-xs text-error">{fields.attachment}</span>}
          </label>

          {error && <p className="text-sm text-error">{error}</p>}

          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit Ticket"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
