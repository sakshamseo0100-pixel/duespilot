// DuesPilot database schema (Drizzle ORM, PostgreSQL).
//
// Works against any Postgres: this sandbox's local instance for dev/testing,
// and a hosted provider (Neon / Supabase both have a free tier) in
// production via Vercel's DATABASE_URL env var. See docs/DEPLOYMENT.md.

import {
  pgTable,
  pgEnum,
  text,
  timestamp,
  doublePrecision,
  boolean,
  integer,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";

const id = () => text("id").primaryKey().$defaultFn(() => createId());

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const roleEnum = pgEnum("role", [
  "OWNER",
  "ADMIN",
  "FINANCE_MANAGER",
  "ACCOUNTS_EXECUTIVE",
  "READ_ONLY",
]);

export const invoiceStatusEnum = pgEnum("invoice_status", [
  "UNPAID",
  "PARTIALLY_PAID",
  "PAID",
  "OVERDUE",
  "DISPUTED",
  "CANCELLED",
]);

export const paymentMethodEnum = pgEnum("payment_method", [
  "NEFT",
  "RTGS",
  "IMPS",
  "UPI",
  "CHEQUE",
  "OTHER",
]);

export const followUpStatusEnum = pgEnum("follow_up_status", [
  "PENDING",
  "SCHEDULED",
  "CONTACTED",
  "PROMISE_TO_PAY",
  "AWAITING_PAYMENT",
  "DISPUTED",
  "RESOLVED",
  "ESCALATED",
]);

export const channelEnum = pgEnum("channel", [
  "EMAIL",
  "WHATSAPP",
  "PHONE_CALL",
  "SMS",
]);

export const disputeCategoryEnum = pgEnum("dispute_category", [
  "QUANTITY",
  "QUALITY",
  "RATE",
  "BILLING",
  "DAMAGE",
  "DELIVERY",
  "OTHER",
]);

export const disputeStatusEnum = pgEnum("dispute_status", [
  "OPEN",
  "UNDER_REVIEW",
  "AWAITING_CUSTOMER",
  "RESOLVED",
  "REJECTED",
]);

export const planKeyEnum = pgEnum("plan_key", ["FREE", "STARTER", "GROWTH", "CUSTOM"]);

export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "ACTIVE",
  "PAST_DUE",
  "CANCELLED",
]);

export const reminderTypeEnum = pgEnum("reminder_type", ["UPCOMING", "OVERDUE", "MANUAL", "LEDGER"]);

export const reminderStatusEnum = pgEnum("reminder_status", [
  "SENT",
  "FAILED",
  "SKIPPED",
]);

export const orgStatusEnum = pgEnum("org_status", ["ACTIVE", "SUSPENDED"]);

export const ticketCategoryEnum = pgEnum("ticket_category", [
  "TECHNICAL_ISSUE",
  "INVOICE_MANAGEMENT",
  "PAYMENT_RECONCILIATION",
  "CUSTOMER_MANAGEMENT",
  "ACCOUNT_LOGIN",
  "SUBSCRIPTION_BILLING",
  "FEATURE_REQUEST",
  "OTHER",
]);

export const ticketPriorityEnum = pgEnum("ticket_priority", ["LOW", "MEDIUM", "HIGH", "URGENT"]);

export const ticketStatusEnum = pgEnum("ticket_status", [
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_CUSTOMER",
  "RESOLVED",
  "CLOSED",
]);

// Who wrote a given ticket message: the customer who raised it, a DuesPilot
// admin replying, or an automated system entry (e.g. "Status changed to In
// Progress") used to build the ticket's visible history without a separate
// status-history table.
export const ticketMessageAuthorEnum = pgEnum("ticket_message_author", ["CUSTOMER", "ADMIN", "SYSTEM"]);

export type TicketCategory = (typeof ticketCategoryEnum.enumValues)[number];
export type TicketPriority = (typeof ticketPriorityEnum.enumValues)[number];
export type TicketStatus = (typeof ticketStatusEnum.enumValues)[number];

export const notificationTypeEnum = pgEnum("notification_type", [
  "PAYMENT",
  "FOLLOWUP",
  "DISPUTE",
  "TICKET",
  "SUBSCRIPTION",
  "SYSTEM",
]);

// Lifecycle of the first-time interactive product tour (see
// src/components/dashboard/onboarding/* and user_onboarding below).
export const onboardingStatusEnum = pgEnum("onboarding_status", [
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLETED",
  "SKIPPED",
]);
export type OnboardingStatus = (typeof onboardingStatusEnum.enumValues)[number];

// ---------------------------------------------------------------------------
// Organizations & users
// ---------------------------------------------------------------------------

// Leads from the public "Request a demo" / contact form. Not tied to an
// organization — these are prospects, not signed-up accounts yet.
export const demoRequests = pgTable("demo_requests", {
  id: id(),
  fullName: text("full_name").notNull(),
  businessName: text("business_name").notNull(),
  businessEmail: text("business_email").notNull(),
  phone: text("phone").notNull(),
  industry: text("industry").notNull(),
  city: text("city").notNull(),
  // These five used to be required fields on the public demo-request form.
  // The form was trimmed down to reduce friction, so they're now nullable —
  // kept (not dropped) so existing leads collected before the trim still
  // show their original answers in the internal leads dashboard.
  monthlyInvoiceVolume: text("monthly_invoice_volume"),
  estimatedOutstanding: text("estimated_outstanding"),
  currentAccountingSoftware: text("current_accounting_software"),
  mainChallenge: text("main_challenge"),
  preferredContactMethod: text("preferred_contact_method"),
  message: text("message"),
  status: text("status").notNull().default("NEW"), // 'NEW' | 'CONTACTED' | 'CONVERTED' | 'DISMISSED'
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Internal product roadmap / gap-analysis tracker for DuesPilot's own team
// (platform admins only) — not visible to customer organizations. Tracks
// what's actually built vs. planned across the product.
export const productFeatures = pgTable("product_features", {
  id: id(),
  featureName: text("feature_name").notNull(),
  category: text("category").notNull(),
  description: text("description"),
  status: text("status").notNull().default("PLANNED"), // IMPLEMENTED | NEEDS_IMPROVEMENT | PLANNED | IN_DEVELOPMENT | BLOCKED
  priority: text("priority").notNull().default("MEDIUM"), // CRITICAL | HIGH | MEDIUM | LOW
  businessImpact: text("business_impact"),
  implementationNotes: text("implementation_notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const organizations = pgTable("organizations", {
  id: id(),
  name: text("name").notNull(),
  // How this organization came to exist: the original hand-seeded demo org,
  // or a real business that signed up through the public /signup flow.
  source: text("source").notNull().default("SEEDED"), // 'SEEDED' | 'SIGNUP'
  // Automated email reminder configuration (used by the daily
  // /api/cron/reminders job — see src/lib/reminder-engine.ts). Real delivery
  // to customers still depends on RESEND_API_KEY + a verified sending
  // domain; see reminderLogs for per-attempt outcomes including failures.
  remindersEmailEnabled: boolean("reminders_email_enabled").notNull().default(true),
  reminderUpcomingDays: integer("reminder_upcoming_days").notNull().default(3),
  // Comma-separated days-overdue milestones, e.g. "3,7,15,30".
  reminderOverdueDays: text("reminder_overdue_days").notNull().default("3,7,15,30"),
  // Reminder rules — who gets chased and when the chasing stops. All
  // "0 = off" for the day-count ones so existing orgs keep today's behaviour.
  //   skipPartPaid: don't remind on invoices that already have a part payment.
  //   skipIfPaidWithinDays: cooling period — no reminder if the customer paid
  //     anything (any invoice) in the last N days.
  //   badDebtAfterDays: stop reminding once an invoice is more than N days
  //     overdue — it's a write-off/legal matter by then, not a nudge.
  reminderSkipPartPaid: boolean("reminder_skip_part_paid").notNull().default(false),
  reminderSkipIfPaidWithinDays: integer("reminder_skip_if_paid_within_days").notNull().default(0),
  reminderBadDebtAfterDays: integer("reminder_bad_debt_after_days").notNull().default(0),
  // Owner digests (see src/lib/digest.ts): emailed to this org's OWNER/ADMIN
  // users by the same daily cron. Daily = yesterday's collections + what's
  // newly due; weekly = Monday ageing summary of the past week.
  digestDailyEnabled: boolean("digest_daily_enabled").notNull().default(false),
  digestWeeklyEnabled: boolean("digest_weekly_enabled").notNull().default(false),
  // Monthly ledger auto-share (see src/lib/ledger-share.ts): on the given
  // day of each month, every customer with an email and a non-zero balance
  // gets their statement plus a link to their self-service portal.
  ledgerAutoshareEnabled: boolean("ledger_autoshare_enabled").notNull().default(false),
  ledgerAutoshareDay: integer("ledger_autoshare_day").notNull().default(2),
  // WhatsApp reminders (see src/lib/whatsapp.ts). Off by default: sending
  // needs Meta Cloud API credentials and approved templates, so switching it
  // on before that is set up would only produce failures. When on, reminders
  // try WhatsApp first and fall back to email per the setting below — a
  // customer with no usable mobile should still be chased, not skipped.
  remindersWhatsappEnabled: boolean("reminders_whatsapp_enabled").notNull().default(false),
  whatsappFallbackToEmail: boolean("whatsapp_fallback_to_email").notNull().default(true),
  // Optional — nothing captures this at signup today, so existing orgs will
  // show "—" until a human fills it in via Settings. Never fabricated.
  phone: text("phone"),
  // Super Admin account control (see src/lib/admin.ts). SUSPENDED blocks
  // every non-platform-admin user of this org from the dashboard and its
  // APIs — it never deletes or hides any customer/invoice/payment data.
  status: orgStatusEnum("status").notNull().default("ACTIVE"),
  suspendedAt: timestamp("suspended_at"),
  suspendedReason: text("suspended_reason"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const users = pgTable(
  "users",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    // Nullable: a user who signed up via Google only has no password set.
    passwordHash: text("password_hash"),
    // Google OAuth subject id, when this account was created/linked via
    // "Continue with Google". Unique when present.
    googleId: text("google_id").unique(),
    role: roleEnum("role").notNull().default("READ_ONLY"),
    active: boolean("active").notNull().default(true),
    // True only for DuesPilot's own operating team (not a customer's OWNER
    // role) — grants access to the cross-organization /dashboard/platform
    // view. Set manually; there is no self-service way to become one.
    isPlatformAdmin: boolean("is_platform_admin").notNull().default(false),
    // Set on every successful password or Google login (not on every
    // request) — shown on the Super Admin businesses list. Null until the
    // first login after this column was added.
    lastLoginAt: timestamp("last_login_at"),
    // Personal profile fields, editable from Dashboard > My Profile. All
    // optional — nothing backfills these for existing users, so they show
    // as empty until a person fills them in themselves. Never fabricated.
    phone: text("phone"),
    designation: text("designation"),
    avatarUrl: text("avatar_url"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("users_org_idx").on(t.organizationId)]
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)]
);

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

export const customers = pgTable(
  "customers",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    code: text("code").notNull(),
    businessName: text("business_name").notNull(),
    contactPerson: text("contact_person").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    gstin: text("gstin"),
    billingAddress: text("billing_address"),
    city: text("city"),
    industry: text("industry"),
    paymentTermsDays: integer("payment_terms_days").notNull().default(30),
    // Credit control (nullable: no limit configured = unrestricted). Used by
    // the risk score's credit-utilization factor and the "over limit" badge
    // on the customer list — see src/lib/risk-score.ts.
    creditLimit: doublePrecision("credit_limit"),
    notes: text("notes"),
    // Self-service portal: an unguessable token that lets this customer open
    // their own statement at /p/<token> with no login (see src/app/p and
    // src/lib/portal.ts). Nullable — generated lazily the first time a link
    // is needed, so existing rows don't all need one up front.
    portalToken: text("portal_token"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("customers_org_code_idx").on(t.organizationId, t.code),
    uniqueIndex("customers_portal_token_idx").on(t.portalToken),
    index("customers_org_idx").on(t.organizationId),
  ]
);

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

export const invoices = pgTable(
  "invoices",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id),
    invoiceNumber: text("invoice_number").notNull(),
    invoiceDate: timestamp("invoice_date").notNull(),
    dueDate: timestamp("due_date").notNull(),
    amount: doublePrecision("amount").notNull(),
    status: invoiceStatusEnum("status").notNull().default("UNPAID"),
    notes: text("notes"),
    cancelledAt: timestamp("cancelled_at"),
    cancelReason: text("cancel_reason"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("invoices_org_customer_number_idx").on(
      t.organizationId,
      t.customerId,
      t.invoiceNumber
    ),
    index("invoices_org_idx").on(t.organizationId),
    index("invoices_org_status_idx").on(t.organizationId, t.status),
    index("invoices_org_duedate_idx").on(t.organizationId, t.dueDate),
  ]
);

// Scanned copies / photos of an invoice (e.g. a physical bill photographed
// on a phone), stored in Vercel Blob. fileUrl is the public Blob URL.
export const invoiceAttachments = pgTable(
  "invoice_attachments",
  {
    id: id(),
    invoiceId: text("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    fileUrl: text("file_url").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedByUserId: text("uploaded_by_user_id").references(() => users.id),
    uploadedAt: timestamp("uploaded_at").notNull().defaultNow(),
  },
  (t) => [index("invoice_attachments_invoice_idx").on(t.invoiceId)]
);

// ---------------------------------------------------------------------------
// Payments & allocations
// ---------------------------------------------------------------------------

export const payments = pgTable(
  "payments",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id),
    amount: doublePrecision("amount").notNull(),
    paymentDate: timestamp("payment_date").notNull(),
    method: paymentMethodEnum("method").notNull(),
    referenceNumber: text("reference_number"),
    notes: text("notes"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("payments_org_idx").on(t.organizationId),
    index("payments_org_customer_idx").on(t.organizationId, t.customerId),
  ]
);

export const paymentAllocations = pgTable(
  "payment_allocations",
  {
    id: id(),
    paymentId: text("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    invoiceId: text("invoice_id")
      .notNull()
      .references(() => invoices.id),
    amount: doublePrecision("amount").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("alloc_payment_idx").on(t.paymentId),
    index("alloc_invoice_idx").on(t.invoiceId),
  ]
);

// ---------------------------------------------------------------------------
// Follow-ups
// ---------------------------------------------------------------------------

export const followUps = pgTable(
  "follow_ups",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id),
    invoiceId: text("invoice_id").references(() => invoices.id),
    status: followUpStatusEnum("status").notNull().default("PENDING"),
    channel: channelEnum("channel").notNull(),
    priority: text("priority").notNull().default("Medium"),
    promiseToPayDate: timestamp("promise_to_pay_date"),
    // Set when the daily cron has already alerted the assignee that this
    // promised date passed without payment — so one broken promise produces
    // exactly one alert, not one per day.
    promiseAlertSentAt: timestamp("promise_alert_sent_at"),
    nextAction: text("next_action"),
    notes: text("notes"),
    assignedToId: text("assigned_to_id").references(() => users.id),
    lastContactAt: timestamp("last_contact_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("followups_org_idx").on(t.organizationId),
    index("followups_org_status_idx").on(t.organizationId, t.status),
  ]
);

export const reminderTemplates = pgTable("reminder_templates", {
  id: id(),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organizations.id),
  name: text("name").notNull(),
  channel: channelEnum("channel").notNull(),
  subject: text("subject"),
  body: text("body").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// One row per automated reminder attempt made by the daily cron job
// (/api/cron/reminders). This is the audit trail that makes the feature
// honest: a SKIPPED or FAILED row (e.g. "customer has no email on file",
// or a Resend sandbox-mode rejection because no custom domain is verified
// yet) is shown in the dashboard exactly like a SENT one, never hidden.
export const reminderLogs = pgTable(
  "reminder_logs",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    // Nullable since LEDGER sends (monthly statements) are per-customer,
    // not per-invoice. UPCOMING/OVERDUE/MANUAL always set it.
    invoiceId: text("invoice_id").references(() => invoices.id, { onDelete: "cascade" }),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id),
    type: reminderTypeEnum("type").notNull(),
    // The milestone this reminder fired for: days before due (UPCOMING) or
    // days past due (OVERDUE). Used as the idempotency key so the same
    // invoice/milestone pair never sends twice.
    daysOffset: integer("days_offset").notNull(),
    channel: channelEnum("channel").notNull().default("EMAIL"),
    status: reminderStatusEnum("status").notNull(),
    recipientEmail: text("recipient_email"),
    // Set when the send went out over WhatsApp instead of email.
    recipientPhone: text("recipient_phone"),
    // Meta's message id. Delivery receipts arrive later on a webhook and are
    // matched back to this row by it, so "sent" and "actually delivered"
    // stay distinguishable — on WhatsApp they are often not the same thing.
    providerMessageId: text("provider_message_id"),
    // Last status Meta reported: sent / delivered / read / failed / undelivered.
    deliveryStatus: text("delivery_status"),
    deliveryUpdatedAt: timestamp("delivery_updated_at"),
    errorMessage: text("error_message"),
    sentAt: timestamp("sent_at").notNull().defaultNow(),
  },
  (t) => [
    index("reminder_logs_org_idx").on(t.organizationId, t.sentAt),
    index("reminder_logs_invoice_milestone_idx").on(t.invoiceId, t.type, t.daysOffset),
    index("reminder_logs_provider_message_idx").on(t.providerMessageId),
  ]
);

// ---------------------------------------------------------------------------
// Disputes
// ---------------------------------------------------------------------------

export const disputes = pgTable(
  "disputes",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id),
    invoiceId: text("invoice_id")
      .notNull()
      .references(() => invoices.id),
    category: disputeCategoryEnum("category").notNull(),
    description: text("description").notNull(),
    status: disputeStatusEnum("status").notNull().default("OPEN"),
    assignedToId: text("assigned_to_id").references(() => users.id),
    nextActionDate: timestamp("next_action_date"),
    resolutionNotes: text("resolution_notes"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("disputes_org_idx").on(t.organizationId),
    index("disputes_org_status_idx").on(t.organizationId, t.status),
  ]
);

// Metadata only — see docs/DEPLOYMENT.md for wiring up real file storage.
export const disputeAttachments = pgTable("dispute_attachments", {
  id: id(),
  disputeId: text("dispute_id")
    .notNull()
    .references(() => disputes.id, { onDelete: "cascade" }),
  fileName: text("file_name").notNull(),
  fileUrl: text("file_url"),
  uploadedAt: timestamp("uploaded_at").notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Customer notes & calls — the manual, HubSpot-style timeline entries behind
// the customer 360 page's "Add Note" / "Log Call" actions. Separate from
// follow_ups (which are actionable collection tasks with a status/priority
// workflow): these are free-form log entries with no status of their own,
// merged client-side into one activity timeline alongside invoices,
// payments, follow-ups and disputes.
// ---------------------------------------------------------------------------

export const customerNoteTypeEnum = pgEnum("customer_note_type", ["NOTE", "CALL"]);

export const customerNotes = pgTable(
  "customer_notes",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => users.id),
    type: customerNoteTypeEnum("type").notNull().default("NOTE"),
    content: text("content").notNull(),
    // Only meaningful when type = CALL, e.g. "Connected", "No answer".
    callOutcome: text("call_outcome"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("customer_notes_org_customer_idx").on(t.organizationId, t.customerId)]
);

// ---------------------------------------------------------------------------
// Subscriptions, plan limits & billing
//
// Limits/feature catalog for FREE/STARTER/GROWTH live in code
// (src/lib/plans.ts), not in a DB table — there's nothing an organization
// can self-configure about them. CUSTOM is the exception: its limits are
// negotiated per organization, so they're stored directly on that org's row
// here (customCustomerLimit etc.) rather than in a shared catalog.
//
// There's no payment-gateway integration yet (see docs/DEPLOYMENT.md) — an
// organization only ever reaches STARTER/GROWTH/CUSTOM here because a
// DuesPilot platform admin set it after confirming payment out of band
// (/dashboard/platform). Nothing in this app ever flips an org onto a paid
// plan just because someone clicked "Upgrade".
// ---------------------------------------------------------------------------

export const organizationSubscriptions = pgTable(
  "organization_subscriptions",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .unique()
      .references(() => organizations.id),
    planKey: planKeyEnum("plan_key").notNull().default("FREE"),
    status: subscriptionStatusEnum("status").notNull().default("ACTIVE"),
    // Only meaningful when planKey = CUSTOM. Null on every other plan —
    // limits for FREE/STARTER/GROWTH come from the plans.ts catalog instead.
    customCustomerLimit: integer("custom_customer_limit"),
    customInvoiceLimit: integer("custom_invoice_limit"),
    customAiMonthlyAllowance: integer("custom_ai_monthly_allowance"),
    // Set once a real payment provider is wired up and a paying cycle is
    // active. Null for FREE orgs and for any org not yet on a verified
    // billing cycle — the billing page shows "—" rather than a fake date.
    currentPeriodStart: timestamp("current_period_start"),
    currentPeriodEnd: timestamp("current_period_end"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  }
);

// One row per AI question actually answered, used purely to compute "how
// many AI requests has this org used this calendar month" against its
// plan's allowance. A question that was blocked (no access / over
// allowance) is never logged here — only real, answered usage counts.
export const aiUsageLog = pgTable(
  "ai_usage_log",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    userId: text("user_id").references(() => users.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("ai_usage_log_org_created_idx").on(t.organizationId, t.createdAt)]
);

// Append-only audit trail of plan changes — separate from the general
// audit_logs table so the billing page can show a clean "plan history"
// without filtering out unrelated activity.
export const subscriptionEvents = pgTable(
  "subscription_events",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    eventType: text("event_type").notNull(), // SIGNUP_FREE | UPGRADE | DOWNGRADE | CUSTOM_CONFIGURED | CANCELLED
    fromPlanKey: planKeyEnum("from_plan_key"),
    toPlanKey: planKeyEnum("to_plan_key").notNull(),
    actorUserId: text("actor_user_id").references(() => users.id),
    detail: text("detail"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("subscription_events_org_idx").on(t.organizationId)]
);

// Real subscription-billing receipts only — populated by a payment
// provider's webhook once one is wired up. Stays empty for every
// organization until real money has actually moved; the billing page shows
// an honest empty state rather than fabricated invoices.
export const billingInvoices = pgTable(
  "billing_invoices",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    planKey: planKeyEnum("plan_key").notNull(),
    amountInr: doublePrecision("amount_inr").notNull(),
    provider: text("provider").notNull(), // e.g. 'RAZORPAY' once wired up
    providerPaymentId: text("provider_payment_id"),
    status: text("status").notNull(), // PAID | FAILED | REFUNDED
    periodStart: timestamp("period_start"),
    periodEnd: timestamp("period_end"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("billing_invoices_org_idx").on(t.organizationId)]
);

// ---------------------------------------------------------------------------
// Super Admin: platform admins, temporary entitlement grants, support
// access, and the admin-specific audit trail.
//
// Nothing here ever edits organization_subscriptions / subscription_events
// (the purchased plan) or billing_invoices (real receipts). A Super Admin
// grant lives entirely in organisation_entitlements and is always
// additional, always time-boxed, and never recorded as a payment.
// ---------------------------------------------------------------------------

// A small, extensible catalog of admin roles rather than a hardcoded enum —
// a new role can be added later with one insert, no migration. Seeded with
// SUPER_ADMIN and SUPPORT_AGENT.
export const adminRoles = pgTable("admin_roles", {
  id: text("id").primaryKey(), // e.g. 'SUPER_ADMIN'
  label: text("label").notNull(),
  description: text("description").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Who is a DuesPilot platform admin. This — not users.isPlatformAdmin — is
// now the source of truth; that boolean column is kept in sync only for
// backward-compatible display. Nobody can create a row here through any
// public or in-app flow; see scripts/provision-super-admin or the
// Admins > "Add admin" action (SUPER_ADMIN-only, itself audited).
export const platformAdmins = pgTable(
  "platform_admins",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => users.id),
    roleId: text("role_id")
      .notNull()
      .references(() => adminRoles.id),
    grantedByUserId: text("granted_by_user_id").references(() => users.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    // Soft-revoke rather than delete, so "who used to be an admin" stays
    // answerable from the audit trail.
    revokedAt: timestamp("revoked_at"),
    revokedByUserId: text("revoked_by_user_id").references(() => users.id),
  },
  (t) => [index("platform_admins_user_idx").on(t.userId)]
);

// The one active temporary grant for an organization (upsert in place,
// mirroring organization_subscriptions' own pattern). Always additional to
// — never a replacement for — the purchased plan in
// organization_subscriptions. See src/lib/subscription.ts for how the two
// are merged into one effective set of limits/features.
export const organisationEntitlements = pgTable(
  "organisation_entitlements",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .unique()
      .references(() => organizations.id),
    // Purely descriptive — drives the "Additional Access: Growth features"
    // label in the UI. Independent of featureKeys below; an admin can grant
    // a plan-equivalent bundle, specific feature keys, or both.
    grantedPlanEquivalent: planKeyEnum("granted_plan_equivalent"),
    // Feature keys this grant unlocks regardless of the purchased plan. See
    // FEATURE_KEYS in src/lib/plans.ts for the closed set.
    featureKeys: text("feature_keys").array().notNull().default([]),
    additionalCustomerLimit: integer("additional_customer_limit"),
    additionalInvoiceLimit: integer("additional_invoice_limit"),
    additionalAiMonthlyAllowance: integer("additional_ai_monthly_allowance"),
    reason: text("reason").notNull(),
    grantedByUserId: text("granted_by_user_id")
      .notNull()
      .references(() => users.id),
    startsAt: timestamp("starts_at").notNull().defaultNow(),
    expiresAt: timestamp("expires_at").notNull(),
    // Set when a Super Admin ends it early, or by the daily sweep once
    // expiresAt has passed (see src/app/api/cron/reminders/route.ts, which
    // also sweeps entitlement/support-session expiry).
    revokedAt: timestamp("revoked_at"),
    revokedByUserId: text("revoked_by_user_id").references(() => users.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("org_entitlements_org_idx").on(t.organizationId)]
);

// A time-limited "act as this organization" session for troubleshooting.
// Never touches the customer's password and never creates a user row —
// while active, the admin's own identity is layered onto the target
// organization's context (see getCurrentUser() in src/lib/auth.ts), always
// visibly, via the banner rendered in src/app/dashboard/layout.tsx.
export const supportAccessSessions = pgTable(
  "support_access_sessions",
  {
    id: id(),
    adminUserId: text("admin_user_id")
      .notNull()
      .references(() => users.id),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    reason: text("reason").notNull(),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    expiresAt: timestamp("expires_at").notNull(),
    // Set either by the explicit "End support access" action or by the
    // daily sweep once expiresAt has passed.
    endedAt: timestamp("ended_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("support_sessions_admin_idx").on(t.adminUserId),
    index("support_sessions_org_idx").on(t.organizationId),
  ]
);

// Every Super Admin action, whether it targets one organization or is
// platform-level (targetOrganizationId null — e.g. adding another admin).
// Separate from audit_logs (which is per-organization and written by an
// org's own users) so the two trails never mix.
export const adminAuditLogs = pgTable(
  "admin_audit_logs",
  {
    id: id(),
    adminUserId: text("admin_user_id")
      .notNull()
      .references(() => users.id),
    targetOrganizationId: text("target_organization_id").references(() => organizations.id),
    action: text("action").notNull(),
    detail: text("detail"),
    metadata: text("metadata"), // JSON-encoded extra context, when useful
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("admin_audit_admin_idx").on(t.adminUserId),
    index("admin_audit_org_idx").on(t.targetOrganizationId),
  ]
);

// ---------------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------------

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    userId: text("user_id").references(() => users.id),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    detail: text("detail"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("audit_org_idx").on(t.organizationId),
    index("audit_org_entity_idx").on(t.organizationId, t.entityType),
  ]
);

// ---------------------------------------------------------------------------
// Support tickets — customer-raised complaints/issues, handled by the
// DuesPilot team from the Super Admin panel. Strictly organisation-scoped on
// the read side: a customer can only ever see tickets whose organizationId
// matches their own session (enforced in the API routes, not just the UI).
// ---------------------------------------------------------------------------

export const supportTickets = pgTable(
  "support_tickets",
  {
    id: id(),
    // Human-facing reference shown to the customer and in the admin panel,
    // e.g. "DP-2026-00001". Generated server-side at creation time, never
    // user-supplied. Unique so two tickets can never collide.
    ticketNumber: text("ticket_number").notNull().unique(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => users.id),
    subject: text("subject").notNull(),
    category: ticketCategoryEnum("category").notNull(),
    priority: ticketPriorityEnum("priority").notNull().default("MEDIUM"),
    description: text("description").notNull(),
    status: ticketStatusEnum("status").notNull().default("OPEN"),
    // A DuesPilot team member (platform_admins.id), not a customer-side
    // user — tickets are assigned within the support team, never to the
    // organisation that raised them.
    assignedToAdminId: text("assigned_to_admin_id").references(() => platformAdmins.id),
    // Snapshot of the org's plan at submission time, shown on the ticket so
    // support has context even if the org's plan changes later.
    planKeyAtSubmission: planKeyEnum("plan_key_at_submission").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at"),
  },
  (t) => [
    index("tickets_org_idx").on(t.organizationId),
    index("tickets_org_status_idx").on(t.organizationId, t.status),
    index("tickets_status_idx").on(t.status),
  ]
);

export const supportTicketAttachments = pgTable(
  "support_ticket_attachments",
  {
    id: id(),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => supportTickets.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    fileUrl: text("file_url").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedByUserId: text("uploaded_by_user_id").references(() => users.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("ticket_attachments_ticket_idx").on(t.ticketId)]
);

// Every reply, internal note and system status-change entry on a ticket,
// in one chronologically ordered table. `internal` entries (admin-only
// notes) are filtered out before anything is shown to the customer — that
// filter lives in the API route, not just the UI, so it can't leak by a
// front-end bug.
export const supportTicketMessages = pgTable(
  "support_ticket_messages",
  {
    id: id(),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => supportTickets.id, { onDelete: "cascade" }),
    authorType: ticketMessageAuthorEnum("author_type").notNull(),
    authorUserId: text("author_user_id").references(() => users.id),
    authorAdminId: text("author_admin_id").references(() => platformAdmins.id),
    body: text("body").notNull(),
    internal: boolean("internal").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("ticket_messages_ticket_idx").on(t.ticketId)]
);

// ---------------------------------------------------------------------------
// Notifications — the top-right bell. Rows are written at the moment of the
// underlying event (payment recorded, dispute status changed, ticket
// replied to, subscription change, etc.), scoped to a single recipient
// user, with a readAt timestamp so "mark as read" has somewhere real to
// write to rather than being UI-only state.
// ---------------------------------------------------------------------------

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    type: notificationTypeEnum("type").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    // Where clicking the notification should navigate to, e.g.
    // "/dashboard/invoices/abc123" or "/dashboard/support/tickets/DP-2026-00001".
    link: text("link"),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    readAt: timestamp("read_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("notifications_user_idx").on(t.userId),
    index("notifications_user_unread_idx").on(t.userId, t.readAt),
  ]
);

// ---------------------------------------------------------------------------
// Onboarding — the interactive first-time product tour. One row per user
// (not per organization), so every individual login — the org's original
// owner, or a teammate invited later — gets their own first-time tour the
// first time *they* reach the dashboard, independent of what the rest of
// their organization has already done. Tracked server-side (not
// localStorage) so status is correct the moment someone logs in from a
// different device or browser.
// ---------------------------------------------------------------------------

export const userOnboarding = pgTable(
  "user_onboarding",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    // Denormalized for cheap org-wide onboarding analytics later, without a
    // join — never used for access control.
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    status: onboardingStatusEnum("status").notNull().default("NOT_STARTED"),
    // 0-based index into the tour's step list. Updated as the user clicks
    // Next/Previous so a tour interrupted by a page refresh or a different
    // device resumes roughly where it left off, instead of always
    // restarting from step 1.
    currentStep: integer("current_step").notNull().default(0),
    startedAt: timestamp("started_at"),
    completedAt: timestamp("completed_at"),
    skippedAt: timestamp("skipped_at"),
    // How many times the full tour has been completed — the welcome popup
    // and the automatic first-login trigger only ever fire once per user
    // regardless, but "Take a Product Tour" in Help & Support can restart it
    // any number of times; this just counts those restarts out of interest.
    timesCompleted: integer("times_completed").notNull().default(0),
    // One-time contextual feature tips (see TourTips component) the user has
    // dismissed, e.g. ["upload_invoice", "add_customer"]. A plain string
    // array so new tip keys can be introduced later without a migration.
    dismissedTips: text("dismissed_tips").array().notNull().default([]),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("user_onboarding_org_idx").on(t.organizationId)]
);

// ---------------------------------------------------------------------------
// Relations (for query API ergonomics)
// ---------------------------------------------------------------------------

export const customersRelations = relations(customers, ({ many }) => ({
  invoices: many(invoices),
  payments: many(payments),
  followUps: many(followUps),
  disputes: many(disputes),
}));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  customer: one(customers, {
    fields: [invoices.customerId],
    references: [customers.id],
  }),
  allocations: many(paymentAllocations),
}));

export const paymentsRelations = relations(payments, ({ one, many }) => ({
  customer: one(customers, {
    fields: [payments.customerId],
    references: [customers.id],
  }),
  allocations: many(paymentAllocations),
}));

export const paymentAllocationsRelations = relations(
  paymentAllocations,
  ({ one }) => ({
    payment: one(payments, {
      fields: [paymentAllocations.paymentId],
      references: [payments.id],
    }),
    invoice: one(invoices, {
      fields: [paymentAllocations.invoiceId],
      references: [invoices.id],
    }),
  })
);

// ---------------------------------------------------------------------------
// Custom fields and saved views (Growth plan and above)
// ---------------------------------------------------------------------------

export const customFieldEntityEnum = pgEnum("custom_field_entity", ["CUSTOMER", "INVOICE"]);

export const customFieldTypeEnum = pgEnum("custom_field_type", [
  "TEXT",
  "NUMBER",
  "DATE",
  "SELECT",
  "BOOLEAN",
]);

// What an organization has decided to track beyond the built-in columns.
//
// Deliberately metadata only: adding a field never alters the customers or
// invoices tables, so one org's fields cannot affect another's queries and
// nothing here can break the core schema.
export const customFieldDefinitions = pgTable(
  "custom_field_definitions",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    entity: customFieldEntityEnum("entity").notNull(),
    // Stable slug used by the API, imports and saved filters. Derived from
    // the label once, then frozen: renaming the label must not orphan the
    // values already stored against it or the views that filter on it.
    key: text("key").notNull(),
    label: text("label").notNull(),
    type: customFieldTypeEnum("type").notNull().default("TEXT"),
    // SELECT only: the allowed options, in display order, as JSON.
    options: text("options"),
    helpText: text("help_text"),
    required: boolean("required").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    // Archived rather than deleted: the values stay readable and a saved
    // view that filters on the field keeps meaning something.
    archivedAt: timestamp("archived_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("custom_field_defs_org_entity_idx").on(t.organizationId, t.entity),
    uniqueIndex("custom_field_defs_org_entity_key_idx").on(t.organizationId, t.entity, t.key),
  ]
);

// One stored value per field per record.
//
// Everything is kept as text and cast on read. A per-type column set would
// be faster to sort on, but it also means a field whose type is corrected
// later loses its data; keeping the raw text means a TEXT field changed to
// NUMBER can still show what was typed.
export const customFieldValues = pgTable(
  "custom_field_values",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    fieldId: text("field_id")
      .notNull()
      .references(() => customFieldDefinitions.id, { onDelete: "cascade" }),
    // The customer or invoice this value belongs to. Not a foreign key
    // because it points at one of two tables depending on the field's
    // entity; deletes are handled explicitly where records are removed.
    recordId: text("record_id").notNull(),
    value: text("value"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("custom_field_values_field_record_idx").on(t.fieldId, t.recordId),
    index("custom_field_values_org_record_idx").on(t.organizationId, t.recordId),
  ]
);

// A named, reloadable set of filters on the customers or invoices list.
//
// userId null means the view is shared with the whole organization; set, it
// belongs to that person alone. Filters are stored as JSON so a view keeps
// working when new filterable fields are added.
export const savedViews = pgTable(
  "saved_views",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    entity: customFieldEntityEnum("entity").notNull(),
    name: text("name").notNull(),
    filters: text("filters").notNull(),
    sortKey: text("sort_key"),
    sortDir: text("sort_dir"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("saved_views_org_entity_idx").on(t.organizationId, t.entity)]
);

export const customFieldDefinitionsRelations = relations(customFieldDefinitions, ({ many }) => ({
  values: many(customFieldValues),
}));

export const customFieldValuesRelations = relations(customFieldValues, ({ one }) => ({
  field: one(customFieldDefinitions, {
    fields: [customFieldValues.fieldId],
    references: [customFieldDefinitions.id],
  }),
}));

// ---------------------------------------------------------------------------
// Public API and outbound webhooks
// ---------------------------------------------------------------------------

export const apiKeyScopeEnum = pgEnum("api_key_scope", ["READ", "READ_WRITE"]);

// Per-organization keys for the public API.
//
// Only a hash of the key is stored, the same way passwords are: a database
// dump, a log line or a support screenshot must not be enough to act as the
// customer. The plaintext is shown exactly once, at creation.
export const apiKeys = pgTable(
  "api_keys",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    name: text("name").notNull(),
    // SHA-256 of the full key. Looked up directly, so it is the index.
    keyHash: text("key_hash").notNull(),
    // First few characters, kept in clear so a key can be recognised in a
    // list without revealing anything usable.
    keyPrefix: text("key_prefix").notNull(),
    scope: apiKeyScopeEnum("scope").notNull().default("READ"),
    createdByUserId: text("created_by_user_id").references(() => users.id),
    lastUsedAt: timestamp("last_used_at"),
    // Revoked rather than deleted, so an audit trail of what a key did
    // survives the key itself.
    revokedAt: timestamp("revoked_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("api_keys_hash_idx").on(t.keyHash),
    index("api_keys_org_idx").on(t.organizationId),
  ]
);

// Where to send events. One organization can have several endpoints, each
// listening for a different set of events.
export const webhookEndpoints = pgTable(
  "webhook_endpoints",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    url: text("url").notNull(),
    description: text("description"),
    // Shared secret used to sign each delivery, so the receiver can tell a
    // real call from anyone who guessed the URL.
    signingSecret: text("signing_secret").notNull(),
    // JSON array of event names this endpoint wants.
    events: text("events").notNull(),
    active: boolean("active").notNull().default(true),
    // Consecutive failures. An endpoint that keeps failing is paused rather
    // than retried forever against a server that has gone away.
    failureCount: integer("failure_count").notNull().default(0),
    lastStatus: integer("last_status"),
    lastAttemptAt: timestamp("last_attempt_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("webhook_endpoints_org_idx").on(t.organizationId)]
);

export const webhookDeliveryStatusEnum = pgEnum("webhook_delivery_status", [
  "PENDING",
  "DELIVERED",
  "FAILED",
]);

// Every attempt, kept so an owner can see what was sent and why it failed
// rather than guessing at the other end's silence.
export const webhookDeliveries = pgTable(
  "webhook_deliveries",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    endpointId: text("endpoint_id")
      .notNull()
      .references(() => webhookEndpoints.id, { onDelete: "cascade" }),
    event: text("event").notNull(),
    payload: text("payload").notNull(),
    status: webhookDeliveryStatusEnum("status").notNull().default("PENDING"),
    attempts: integer("attempts").notNull().default(0),
    responseCode: integer("response_code"),
    error: text("error"),
    // When the next retry becomes due. Null once delivered or given up on.
    nextAttemptAt: timestamp("next_attempt_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("webhook_deliveries_org_idx").on(t.organizationId, t.createdAt),
    index("webhook_deliveries_pending_idx").on(t.status, t.nextAttemptAt),
  ]
);

// ---------------------------------------------------------------------------
// Inbound connections — receiving data from other platforms
// ---------------------------------------------------------------------------

// A URL of this organization's own that any other system can POST to.
//
// The public API is for people who write code. This is for everyone else:
// paste the URL into HubSpot, Zoho, a Google Form or whatever already sends
// webhooks, send one test, then map its fields to ours on screen. No key to
// handle, no code, no support call.
export const inboundEndpoints = pgTable(
  "inbound_endpoints",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    name: text("name").notNull(),
    // The unguessable part of the URL. This is the only credential, so it is
    // long and random, and rotating it is just replacing this value.
    token: text("token").notNull(),
    // What an accepted payload creates.
    entity: customFieldEntityEnum("entity").notNull(),
    // JSON: our field name -> dotted path into the received payload.
    mapping: text("mapping"),
    // Nothing is created until the owner has seen real payloads and mapped
    // them. Before that we only record what arrived, so a platform's test
    // call cannot fill the account with half-formed records.
    active: boolean("active").notNull().default(false),
    lastReceivedAt: timestamp("last_received_at"),
    receivedCount: integer("received_count").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("inbound_endpoints_token_idx").on(t.token),
    index("inbound_endpoints_org_idx").on(t.organizationId),
  ]
);

export const inboundReceiptStatusEnum = pgEnum("inbound_receipt_status", [
  "SAMPLE",
  "CREATED",
  "DUPLICATE",
  "REJECTED",
]);

// Every payload that arrived, with what we did about it.
//
// Kept because the first question when a sync looks wrong is always "did it
// even reach you, and what did it actually send?" — and the answer has to be
// visible to the owner, not only in our logs.
export const inboundReceipts = pgTable(
  "inbound_receipts",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    endpointId: text("endpoint_id")
      .notNull()
      .references(() => inboundEndpoints.id, { onDelete: "cascade" }),
    payload: text("payload").notNull(),
    status: inboundReceiptStatusEnum("status").notNull(),
    // What was created, when something was.
    recordId: text("record_id"),
    message: text("message"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("inbound_receipts_endpoint_idx").on(t.endpointId, t.createdAt)]
);

// ---------------------------------------------------------------------------
// OAuth CRM connections — one-click "Connect to HubSpot/Zoho"
// ---------------------------------------------------------------------------

// Unlike inbound_endpoints (the other side pushes to a URL we hand out),
// this is us pulling: the organization authorizes DuesPilot inside the CRM's
// own consent screen, and we poll its contacts API from then on. Deliberately
// a separate table and a separate flow rather than a variant of
// inboundEndpoints — the two share nothing (no token-in-URL, no field
// mapping UI, no webhook payloads) and conflating them would make both
// harder to read.
export const oauthProviderEnum = pgEnum("oauth_provider", ["HUBSPOT", "ZOHO"]);

export const oauthConnections = pgTable(
  "oauth_connections",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    provider: oauthProviderEnum("provider").notNull(),
    // Encrypted at rest (see src/lib/crypto.ts) — unlike an API key or a
    // webhook signing secret, these cannot be one-way hashed: we need the
    // plaintext back to call the provider's API on the organization's
    // behalf.
    accessToken: text("access_token").notNull(),
    refreshToken: text("refresh_token").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    // What the connected account is called, shown in the UI so an owner can
    // tell at a glance which HubSpot portal or Zoho org this is — e.g. a
    // HubSpot portal ID, or a Zoho org name.
    accountLabel: text("account_label"),
    // Zoho's API lives on a different host per data center (.com/.in/.eu/…),
    // decided at authorization time and required on every call after.
    // Unused for HubSpot, which has one fixed API host.
    apiDomain: text("api_domain"),
    connectedByUserId: text("connected_by_user_id").references(() => users.id),
    lastSyncedAt: timestamp("last_synced_at"),
    lastSyncError: text("last_sync_error"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    // One connection per provider per org — connecting again replaces it
    // rather than creating a second, ambiguous one.
    uniqueIndex("oauth_connections_org_provider_idx").on(t.organizationId, t.provider),
  ]
);
