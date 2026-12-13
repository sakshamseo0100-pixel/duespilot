// Thin fetch wrapper used by dashboard client components. Centralizes
// error handling (surfacing field-level validation errors from
// src/lib/api-helpers.ts's ValidationError) so every page doesn't repeat it.

export class ApiError extends Error {
  fields?: Record<string, string>;
  status: number;
  // The full parsed JSON error body. Most call sites only need .message /
  // .fields, but a structured error (like the 402 plan-limit response from
  // src/lib/api-helpers.ts) carries extra fields — code, limit, current,
  // suggestedPlan, etc. — that this exposes without every consumer needing
  // its own bespoke type.
  body?: Record<string, unknown>;
  constructor(message: string, status: number, fields?: Record<string, string>, body?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.fields = fields;
    this.body = body;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status, data.fields, data);
  }
  return res.json();
}

async function requestNoJsonHeader<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status, data.fields, data);
  }
  return res.json();
}

export const api = {
  get: <T>(url: string) => request<T>(url),
  post: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: "POST", body: body !== undefined ? JSON.stringify(body) : undefined }),
  patch: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: "PATCH", body: body !== undefined ? JSON.stringify(body) : undefined }),
  delete: <T>(url: string) => request<T>(url, { method: "DELETE" }),
  // Multipart upload — the browser sets its own Content-Type (with
  // boundary), so this bypasses the JSON-header wrapper above.
  upload: <T>(url: string, formData: FormData) =>
    requestNoJsonHeader<T>(url, { method: "POST", body: formData }),
};

// --- shared types mirroring API responses -----------------------------

export type EffectiveStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "DISPUTED" | "CANCELLED";

export type InvoiceRow = {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  invoiceDate: string;
  dueDate: string;
  amount: number;
  allocated: number;
  outstanding: number;
  status: EffectiveStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  attachmentCount?: number;
};

export type InvoiceAttachment = {
  id: string;
  fileName: string;
  fileUrl: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
};

export type RiskTier = "LOW" | "MEDIUM" | "HIGH";

export type RiskBreakdown = {
  paidLateRatio: number;
  avgDaysOverdue: number;
  overdueInvoiceCount: number;
  brokenPromiseCount: number;
  creditUtilization: number | null;
};

export type RiskFactor = {
  key: "paidLate" | "overdueAge" | "overdueCount" | "brokenPromises" | "creditUsed";
  label: string;
  detail: string;
  points: number;
  maxPoints: number;
  clean: boolean;
};

export type CustomFieldValues = Record<string, string | null>;

export type CustomerRow = {
  id: string;
  code: string;
  businessName: string;
  contactPerson: string;
  phone: string;
  email: string | null;
  gstin: string | null;
  city: string | null;
  industry: string | null;
  paymentTermsDays: number;
  creditLimit: number | null;
  notes: string | null;
  totalInvoiced: number;
  totalOutstanding: number;
  totalOverdue: number;
  invoiceCount: number;
  riskScore: number;
  riskTier: RiskTier;
  riskBreakdown: RiskBreakdown;
  riskFactors: RiskFactor[];
  customFields?: Record<string, string | null>;
};

export type WorklistRow = {
  customerId: string;
  businessName: string;
  contactPerson: string;
  phone: string;
  email: string | null;
  totalOutstanding: number;
  creditLimit: number | null;
  creditExposure: "NONE" | "APPROACHING" | "OVER";
  riskScore: number;
  riskTier: RiskTier;
  breakdown: RiskBreakdown;
  factors: RiskFactor[];
  recommendedAction: string;
};

export type PaymentRow = {
  id: string;
  customerId: string;
  customerName: string;
  amount: number;
  paymentDate: string;
  method: "NEFT" | "RTGS" | "IMPS" | "UPI" | "CHEQUE" | "OTHER";
  referenceNumber: string | null;
  notes: string | null;
  allocated: number;
  unallocated: number;
};

export type FollowUpRow = {
  id: string;
  customerId: string;
  customerName: string;
  invoiceId: string | null;
  invoiceNumber: string | null;
  status: string;
  channel: string;
  priority: string;
  promiseToPayDate: string | null;
  nextAction: string | null;
  notes: string | null;
  assignedToId: string | null;
  assignedToName: string | null;
  lastContactAt: string | null;
  createdAt: string;
};

export type DisputeRow = {
  id: string;
  customerId: string;
  customerName: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceAmount: number;
  category: string;
  description: string;
  status: string;
  assignedToId: string | null;
  assignedToName: string | null;
  nextActionDate: string | null;
  resolutionNotes: string | null;
  createdAt: string;
};

export type ForecastResult = {
  totalOutstanding: number;
  dueWithin7Days: number;
  dueWithin30Days: number;
  delayedExposure: number;
  highRiskReceivables: number;
  expected7Days: { bestCase: number; conservative: number };
  expected30Days: { bestCase: number; conservative: number };
};

export type RangeReportDay = {
  day: string;
  newCustomers: number;
  invoicesCreated: number;
  paymentsReceivedCount: number;
  paymentsReceivedAmount: number;
  disputesRaised: number;
  reconciliationsCount: number;
};

export type RangeReport = {
  start: string;
  end: string;
  daily: RangeReportDay[];
  totals: {
    newCustomers: number;
    invoicesCreated: number;
    paymentsReceivedCount: number;
    paymentsReceivedAmount: number;
    disputesRaised: number;
    reconciliationsCount: number;
  };
};

export type ReminderSettings = {
  remindersEmailEnabled: boolean;
  reminderUpcomingDays: number;
  reminderOverdueDays: string; // comma-separated, e.g. "3,7,15,30"
  // Reminder rules (0 = off for the day counts)
  reminderSkipPartPaid: boolean;
  reminderSkipIfPaidWithinDays: number;
  reminderBadDebtAfterDays: number;
  // Owner digests
  digestDailyEnabled: boolean;
  digestWeeklyEnabled: boolean;
  // Monthly ledger statements to customers
  ledgerAutoshareEnabled: boolean;
  ledgerAutoshareDay: number; // 1-28
  // WhatsApp reminders
  remindersWhatsappEnabled: boolean;
  whatsappFallbackToEmail: boolean;
  /** Server-side: whether this deployment has Cloud API credentials at all. */
  whatsappConfigured?: boolean;
  whatsappSetupHint?: string | null;
};

export type ReminderLogRow = {
  id: string;
  invoiceId: string | null;
  invoiceNumber: string | null;
  customerId: string;
  customerName: string;
  type: "UPCOMING" | "OVERDUE" | "MANUAL" | "LEDGER";
  daysOffset: number;
  channel: string;
  status: "SENT" | "FAILED" | "SKIPPED";
  recipientEmail: string | null;
  errorMessage: string | null;
  sentAt: string;
};

export type CustomerNoteRow = {
  id: string;
  customerId: string;
  type: "NOTE" | "CALL";
  content: string;
  callOutcome: string | null;
  authorId: string | null;
  authorName: string | null;
  createdAt: string;
};

export type TeamUserRow = {
  id: string;
  name: string;
  email: string;
  role: "OWNER" | "ADMIN" | "FINANCE_MANAGER" | "ACCOUNTS_EXECUTIVE" | "READ_ONLY";
  active: boolean;
  createdAt: string;
};
