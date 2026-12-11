// Support ticket display labels and type guards — pure constants, no
// database import, so this is safe to import from client components (the
// Help & Support centre) as well as server routes. DB-touching ticket
// helpers (ticket number generation, author name lookups) live in
// src/lib/tickets-server.ts instead, kept separate specifically so this
// file never accidentally pulls the Postgres driver into a client bundle.

import type { TicketCategory, TicketPriority, TicketStatus } from "@/db/schema";

export const TICKET_CATEGORY_LABELS: Record<string, string> = {
  TECHNICAL_ISSUE: "Technical Issue",
  INVOICE_MANAGEMENT: "Invoice Management",
  PAYMENT_RECONCILIATION: "Payment / Reconciliation",
  CUSTOMER_MANAGEMENT: "Customer Management",
  ACCOUNT_LOGIN: "Account / Login",
  SUBSCRIPTION_BILLING: "Subscription / Billing",
  FEATURE_REQUEST: "Feature Request",
  OTHER: "Other",
};

export const TICKET_PRIORITY_LABELS: Record<string, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

export const TICKET_STATUS_LABELS: Record<string, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  WAITING_FOR_CUSTOMER: "Waiting for Customer",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export const TICKET_CATEGORIES = Object.keys(TICKET_CATEGORY_LABELS) as TicketCategory[];
export const TICKET_PRIORITIES = Object.keys(TICKET_PRIORITY_LABELS) as TicketPriority[];
export const TICKET_STATUSES = Object.keys(TICKET_STATUS_LABELS) as TicketStatus[];

export function isTicketCategory(v: string): v is TicketCategory {
  return (TICKET_CATEGORIES as string[]).includes(v);
}
export function isTicketPriority(v: string): v is TicketPriority {
  return (TICKET_PRIORITIES as string[]).includes(v);
}
export function isTicketStatus(v: string): v is TicketStatus {
  return (TICKET_STATUSES as string[]).includes(v);
}
