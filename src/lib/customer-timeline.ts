// Merges every kind of customer record (invoices, payments, follow-ups,
// disputes, manual notes/calls) into one chronological activity feed for
// the customer 360 page — a HubSpot-style timeline built entirely from
// real rows already loaded for that customer, nothing synthesized.

import { formatINR } from "@/lib/utils";

export type TimelineEventType = "invoice" | "payment" | "followup" | "dispute" | "note" | "call";

export type TimelineEvent = {
  id: string;
  type: TimelineEventType;
  date: string;
  title: string;
  description?: string;
  author?: string | null;
};

type InvoiceLike = { id: string; invoiceNumber: string; invoiceDate: string; amount: number; dueDate: string };
type PaymentLike = { id: string; amount: number; paymentDate: string; method: string; referenceNumber: string | null };
type FollowUpLike = {
  id: string;
  channel: string;
  status: string;
  nextAction: string | null;
  createdAt: string;
  assignedToName?: string | null;
};
type DisputeLike = {
  id: string;
  invoiceNumber?: string | null;
  category: string;
  description: string;
  status: string;
  resolutionNotes?: string | null;
  createdAt: string;
  assignedToName?: string | null;
};
type NoteLike = {
  id: string;
  type: "NOTE" | "CALL";
  content: string;
  callOutcome: string | null;
  createdAt: string;
  authorName?: string | null;
};

export function buildCustomerTimeline(args: {
  invoices: InvoiceLike[];
  payments: PaymentLike[];
  followUps: FollowUpLike[];
  disputes: DisputeLike[];
  notes: NoteLike[];
}): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  for (const inv of args.invoices) {
    events.push({
      id: `invoice-${inv.id}`,
      type: "invoice",
      date: inv.invoiceDate,
      title: `Invoice ${inv.invoiceNumber} created`,
      description: `${formatINR(inv.amount)} · due ${new Date(inv.dueDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`,
    });
  }

  for (const p of args.payments) {
    events.push({
      id: `payment-${p.id}`,
      type: "payment",
      date: p.paymentDate,
      title: "Payment received",
      description: `${formatINR(p.amount)} via ${p.method.replace(/_/g, " ")}${p.referenceNumber ? ` · ${p.referenceNumber}` : ""}`,
    });
  }

  for (const f of args.followUps) {
    events.push({
      id: `followup-${f.id}`,
      type: "followup",
      date: f.createdAt,
      title: `Follow-up logged · ${f.channel.replace(/_/g, " ")}`,
      description: `${f.status.replace(/_/g, " ")}${f.nextAction ? ` · ${f.nextAction}` : ""}`,
      author: f.assignedToName,
    });
  }

  for (const d of args.disputes) {
    // "Dispute raised" is only accurate the moment it's logged — once it's
    // actually been resolved or rejected, the timeline should say so rather
    // than keep calling a closed dispute "raised" forever.
    const verb =
      d.status === "RESOLVED" ? "resolved" : d.status === "REJECTED" ? "rejected" : "raised";
    const invoiceNote = d.invoiceNumber ? `Invoice ${d.invoiceNumber} — ` : "";
    // Once resolved/rejected, lead with the resolution note (what actually
    // happened) rather than repeating the original complaint verbatim,
    // which is what made two entries for the same dispute look identical.
    const body =
      (d.status === "RESOLVED" || d.status === "REJECTED") && d.resolutionNotes
        ? d.resolutionNotes
        : d.description;
    events.push({
      id: `dispute-${d.id}`,
      type: "dispute",
      date: d.createdAt,
      title: `Dispute ${verb} · ${d.category.replace(/_/g, " ")}`,
      description: `${invoiceNote}${d.status.replace(/_/g, " ")} — ${body}`,
      author: d.assignedToName,
    });
  }

  for (const n of args.notes) {
    events.push({
      id: `note-${n.id}`,
      type: n.type === "CALL" ? "call" : "note",
      date: n.createdAt,
      title: n.type === "CALL" ? `Call logged${n.callOutcome ? ` · ${n.callOutcome}` : ""}` : "Note added",
      description: n.content,
      author: n.authorName,
    });
  }

  return events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}
