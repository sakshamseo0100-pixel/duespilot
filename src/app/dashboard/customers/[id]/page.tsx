"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft, Mail, Phone, MapPin, Loader2, Pencil, StickyNote, PhoneCall, Wallet,
  FileText, AlertTriangle, ShieldAlert, Clock, Building2, Hash, CreditCard, Link2, Check, Scale,
} from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge, InvoiceStatusBadge, type InvoiceEffectiveStatus } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { StatCard } from "@/components/dashboard/StatCard";
import { ActivityTimeline } from "@/components/dashboard/customer/ActivityTimeline";
import { NoteModal } from "@/components/dashboard/customer/NoteModal";
import { RecordPaymentModal } from "@/components/dashboard/customer/RecordPaymentModal";
import { EditCustomerModal } from "@/components/dashboard/customer/EditCustomerModal";
import { FeatureTip } from "@/components/dashboard/onboarding/FeatureTip";
import { formatINR, formatDate } from "@/lib/utils";
import { CustomFieldList, useCustomFields } from "@/components/dashboard/CustomFieldInputs";
import { RiskScoreExplain } from "@/components/dashboard/RiskScoreExplain";
import { api, ApiError, type RiskTier, type RiskBreakdown, type RiskFactor, type ReminderSettings, type CustomerNoteRow } from "@/lib/api-client";
import { buildCustomerTimeline } from "@/lib/customer-timeline";
import { useSession } from "@/components/dashboard/SessionContext";

const RISK_TONE: Record<RiskTier, "success" | "warning" | "error"> = {
  LOW: "success",
  MEDIUM: "warning",
  HIGH: "error",
};
const CAN_MANAGE = ["OWNER", "ADMIN", "FINANCE_MANAGER"];
const CAN_ACT = ["OWNER", "ADMIN", "FINANCE_MANAGER", "ACCOUNTS_EXECUTIVE"];
const DISPUTE_TONE: Record<string, "error" | "warning" | "blue" | "success" | "neutral"> = {
  OPEN: "error",
  UNDER_REVIEW: "warning",
  AWAITING_CUSTOMER: "blue",
  RESOLVED: "success",
  REJECTED: "neutral",
};

type CustomerInvoice = { id: string; invoiceNumber: string; invoiceDate: string; dueDate: string; amount: number; allocated: number; outstanding: number; status: InvoiceEffectiveStatus };
type CustomerPayment = { id: string; amount: number; paymentDate: string; method: string; referenceNumber: string | null; notes: string | null; allocated: number; unallocated: number };
type CustomerFollowUp = { id: string; invoiceId: string | null; invoiceNumber: string | null; status: string; channel: string; priority: string; promiseToPayDate: string | null; nextAction: string | null; notes: string | null; assignedToName: string | null; lastContactAt: string | null; createdAt: string };
type CustomerDispute = { id: string; invoiceId: string; invoiceNumber: string | null; category: string; description: string; status: string; assignedToName: string | null; nextActionDate: string | null; resolutionNotes: string | null; createdAt: string };

type CustomerDetail = {
  id: string;
  code: string;
  businessName: string;
  contactPerson: string;
  phone: string;
  email: string | null;
  gstin: string | null;
  billingAddress: string | null;
  city: string | null;
  industry: string | null;
  paymentTermsDays: number;
  creditLimit: number | null;
  notes: string | null;
  createdAt: string;
  invoices: CustomerInvoice[];
  payments: CustomerPayment[];
  followUps: CustomerFollowUp[];
  disputes: CustomerDispute[];
  totals: { totalInvoiced: number; totalOutstanding: number; totalOverdue: number };
  riskScore: number;
  riskTier: RiskTier;
  riskBreakdown: RiskBreakdown;
  riskFactors: RiskFactor[];
  paymentBehaviour: {
    settledInvoiceCount: number;
    avgPaymentDelayDays: number | null;
    onTimeRate: number | null;
    promiseKeptRate: number | null;
    promiseCount: number;
    trend: "IMPROVING" | "WORSENING" | "STEADY" | "NOT_ENOUGH_DATA";
  } | null;
  customFields?: Record<string, string | null>;
};

const TABS = ["Overview", "Activities", "Invoices", "Payments", "Follow-ups", "Disputes"] as const;
type Tab = (typeof TABS)[number];

export default function CustomerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const session = useSession();
  const canManage = CAN_MANAGE.includes(session.role);
  const canAct = CAN_ACT.includes(session.role);

  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const { defs: customDefs } = useCustomFields("CUSTOMER");
  const [notes, setNotes] = useState<CustomerNoteRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("Overview");
  const [sendingReminder, setSendingReminder] = useState(false);
  const [reminderResult, setReminderResult] = useState<string | null>(null);
  const [remindersEnabled, setRemindersEnabled] = useState<boolean | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [portalCopying, setPortalCopying] = useState(false);
  const [portalCopied, setPortalCopied] = useState(false);

  async function copyPortalLink() {
    setPortalCopying(true);
    try {
      const { url } = await api.get<{ url: string }>(`/api/customers/${id}/portal-link`);
      await navigator.clipboard.writeText(url);
      setPortalCopied(true);
      setTimeout(() => setPortalCopied(false), 2500);
    } catch {
      // Clipboard can be blocked (http, iframe); fall back to showing it.
      const { url } = await api.get<{ url: string }>(`/api/customers/${id}/portal-link`).catch(() => ({ url: "" }));
      if (url) window.prompt("Copy this statement link:", url);
    } finally {
      setPortalCopying(false);
    }
  }
  const [noteModal, setNoteModal] = useState<"NOTE" | "CALL" | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);

  function load() {
    api
      .get<CustomerDetail>(`/api/customers/${id}`)
      .then(setCustomer)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load customer."))
      .finally(() => setLoading(false));
    api.get<CustomerNoteRow[]>(`/api/customers/${id}/notes`).then(setNotes).catch(() => setNotes([]));
    api
      .get<ReminderSettings>("/api/org/reminder-settings")
      .then((s) => setRemindersEnabled(s.remindersEmailEnabled))
      .catch(() => setRemindersEnabled(null));
  }
  useEffect(load, [id]);

  async function sendReminderNow() {
    setSendingReminder(true);
    setReminderResult(null);
    try {
      const res = await api.post<{ ok: boolean; invoiceNumber?: string; error?: string }>(
        "/api/collections/send-reminder",
        { customerId: id }
      );
      setReminderResult(res.ok ? `Sent for invoice ${res.invoiceNumber}.` : `Failed: ${res.error}`);
    } catch (err) {
      setReminderResult(err instanceof ApiError ? `Failed: ${err.message}` : "Could not send reminder.");
    } finally {
      setSendingReminder(false);
    }
  }

  if (loading) {
    return <Loader2 className="mx-auto mt-20 h-6 w-6 animate-spin text-ink-soft" />;
  }
  if (error === "Customer not found") notFound();
  if (error || !customer) {
    return <Card className="p-6 text-sm text-error">{error ?? "Customer not found."}</Card>;
  }

  const initials = customer.businessName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  const openInvoices = customer.invoices.filter((i) => i.outstanding > 0 && i.status !== "CANCELLED");
  const pendingFollowUps = customer.followUps.filter((f) => ["PENDING", "SCHEDULED", "ESCALATED"].includes(f.status));
  const openDisputes = customer.disputes.filter((d) => !["RESOLVED", "REJECTED"].includes(d.status));
  const lastPayment = customer.payments[0] ?? null;

  const timeline = buildCustomerTimeline({
    invoices: customer.invoices,
    payments: customer.payments,
    followUps: customer.followUps,
    disputes: customer.disputes,
    notes,
  });

  return (
    <div className="space-y-6">
      <Link href="/dashboard/customers" className="inline-flex items-center gap-1 text-sm font-medium text-blue hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Customers
      </Link>

      {/* Header */}
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-navy text-lg font-bold text-white">
              {initials || "?"}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-ink">{customer.businessName}</h2>
                <Badge tone="neutral">{customer.code}</Badge>
                <Badge tone={RISK_TONE[customer.riskTier]}>{customer.riskTier} risk</Badge>
              </div>
              <p className="mt-1 text-sm text-ink-soft">
                {customer.industry ?? "—"} &middot; {customer.city ?? "—"} &middot; Net {customer.paymentTermsDays} terms
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {canManage && (
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={copyPortalLink} disabled={portalCopying} title="Copy the customer's self-service statement link">
              {portalCopied ? <Check className="h-3.5 w-3.5 text-success" /> : portalCopying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
              {portalCopied ? "Link copied" : "Statement link"}
            </Button>
            {canAct && (
              <>
                <Button variant="outline" size="sm" onClick={() => setNoteModal("NOTE")}>
                  <StickyNote className="h-3.5 w-3.5" /> Add Note
                </Button>
                <Button variant="outline" size="sm" onClick={() => setNoteModal("CALL")}>
                  <PhoneCall className="h-3.5 w-3.5" /> Log Call
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  href={`/dashboard/customers/${customer.id}/legal-notice`}
                  title="Generate a formal payment demand notice (template, not legal advice)"
                >
                  <Scale className="h-3.5 w-3.5" /> Legal Notice
                </Button>
                <FeatureTip tip="record_payment" message="Record full or partial customer payments.">
                  <Button size="sm" onClick={() => setPaymentOpen(true)}>
                    <Wallet className="h-3.5 w-3.5" /> Record Payment
                  </Button>
                </FeatureTip>
              </>
            )}
          </div>
        </div>
      </Card>

      {/* KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={FileText} label="Total Invoiced" value={formatINR(customer.totals.totalInvoiced, { compact: true })} tone="navy" />
        <StatCard icon={Wallet} label="Outstanding" value={formatINR(customer.totals.totalOutstanding, { compact: true })} tone="warning" />
        <StatCard icon={AlertTriangle} label="Overdue" value={formatINR(customer.totals.totalOverdue, { compact: true })} tone="error" />
        <StatCard
          icon={ShieldAlert}
          label="Risk Score"
          value={`${customer.riskScore}/100`}
          sub={customer.riskTier}
          tone={RISK_TONE[customer.riskTier]}
        />
      </div>

      {/* Tabs + content (left) / sidebar (right) */}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <div className="flex gap-1 overflow-x-auto border-b border-border">
            {TABS.map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition ${
                  tab === t ? "border-blue text-blue" : "border-transparent text-ink-soft hover:text-ink"
                }`}
              >
                {t}
                {t === "Follow-ups" && pendingFollowUps.length > 0 && (
                  <span className="ml-1.5 rounded-full bg-bg px-1.5 py-0.5 text-xs">{pendingFollowUps.length}</span>
                )}
                {t === "Disputes" && openDisputes.length > 0 && (
                  <span className="ml-1.5 rounded-full bg-bg px-1.5 py-0.5 text-xs">{openDisputes.length}</span>
                )}
              </button>
            ))}
          </div>

          {tab === "Overview" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <QuickStat label="Open Invoices" value={String(openInvoices.length)} />
                <QuickStat label="Pending Follow-ups" value={String(pendingFollowUps.length)} />
                <QuickStat label="Open Disputes" value={String(openDisputes.length)} />
                <QuickStat label="Last Payment" value={lastPayment ? formatDate(lastPayment.paymentDate) : "—"} />
              </div>
              <Card>
                <CardHeader className="flex items-center justify-between">
                  <h3 className="font-semibold text-ink">Recent Activity</h3>
                  {timeline.length > 6 && (
                    <button onClick={() => setTab("Activities")} className="text-xs font-medium text-blue hover:underline">
                      View all &rarr;
                    </button>
                  )}
                </CardHeader>
                <CardBody>
                  <ActivityTimeline events={timeline.slice(0, 6)} />
                </CardBody>
              </Card>
            </div>
          )}

          {tab === "Activities" && (
            <Card>
              <CardHeader><h3 className="font-semibold text-ink">All Activity</h3></CardHeader>
              <CardBody>
                <ActivityTimeline events={timeline} />
              </CardBody>
            </Card>
          )}

          {tab === "Invoices" && (
            <Card>
              <CardBody className="overflow-x-auto">
                {customer.invoices.length === 0 ? (
                  <p className="text-sm text-ink-soft">No invoices yet.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-ink-soft">
                        <th className="pb-2 font-medium">Invoice #</th>
                        <th className="pb-2 font-medium">Date</th>
                        <th className="pb-2 font-medium">Due</th>
                        <th className="pb-2 font-medium text-right">Amount</th>
                        <th className="pb-2 font-medium text-right">Outstanding</th>
                        <th className="pb-2 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customer.invoices.map((inv) => (
                        <tr key={inv.id} className="border-b border-border last:border-0">
                          <td className="py-2.5 font-medium text-ink">{inv.invoiceNumber}</td>
                          <td className="py-2.5 text-ink-soft">{formatDate(inv.invoiceDate)}</td>
                          <td className="py-2.5 text-ink-soft">{formatDate(inv.dueDate)}</td>
                          <td className="py-2.5 text-right text-ink">{formatINR(inv.amount)}</td>
                          <td className="py-2.5 text-right font-semibold text-ink">{formatINR(inv.outstanding)}</td>
                          <td className="py-2.5 text-right"><InvoiceStatusBadge status={inv.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardBody>
            </Card>
          )}

          {tab === "Payments" && (
            <Card>
              <CardBody className="overflow-x-auto">
                {customer.payments.length === 0 ? (
                  <p className="text-sm text-ink-soft">No payments recorded yet.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-ink-soft">
                        <th className="pb-2 font-medium">Date</th>
                        <th className="pb-2 font-medium">Method</th>
                        <th className="pb-2 font-medium">Reference</th>
                        <th className="pb-2 font-medium text-right">Amount</th>
                        <th className="pb-2 font-medium text-right">Unallocated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customer.payments.map((p) => (
                        <tr key={p.id} className="border-b border-border last:border-0">
                          <td className="py-2.5 text-ink-soft">{formatDate(p.paymentDate)}</td>
                          <td className="py-2.5 text-ink">{p.method.replace(/_/g, " ")}</td>
                          <td className="py-2.5 text-ink-soft">{p.referenceNumber ?? "—"}</td>
                          <td className="py-2.5 text-right font-semibold text-success">{formatINR(p.amount)}</td>
                          <td className="py-2.5 text-right text-ink-soft">
                            {p.unallocated > 0.01 ? formatINR(p.unallocated) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardBody>
            </Card>
          )}

          {tab === "Follow-ups" && (
            <div className="space-y-3">
              {customer.followUps.length === 0 && <Card className="p-6 text-sm text-ink-soft">No follow-ups logged.</Card>}
              {customer.followUps.map((f) => (
                <Card key={f.id} className="p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={f.priority === "High" ? "error" : f.priority === "Medium" ? "warning" : "neutral"}>{f.priority} priority</Badge>
                    <Badge tone="blue">{f.channel.replace(/_/g, " ")}</Badge>
                    <Badge tone="neutral">{f.status.replace(/_/g, " ")}</Badge>
                    {f.assignedToName && <Badge tone="neutral">Assigned: {f.assignedToName}</Badge>}
                  </div>
                  <p className="mt-2 text-sm text-ink-soft">
                    {f.invoiceNumber ?? "—"} &middot; Next action: {f.nextAction ?? "—"}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    Last contact {f.lastContactAt ? formatDate(f.lastContactAt) : "never"}
                    {f.promiseToPayDate && <> &middot; Promise to pay {formatDate(f.promiseToPayDate)}</>}
                  </p>
                </Card>
              ))}
            </div>
          )}

          {tab === "Disputes" && (
            <div className="space-y-3">
              {customer.disputes.length === 0 && <Card className="p-6 text-sm text-ink-soft">No disputes raised.</Card>}
              {customer.disputes.map((d) => (
                <Card key={d.id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">{d.category.replace(/_/g, " ")}</Badge>
                      <Badge tone={DISPUTE_TONE[d.status] ?? "neutral"}>{d.status.replace(/_/g, " ")}</Badge>
                      {d.invoiceNumber && <span className="text-sm text-ink-soft">{d.invoiceNumber}</span>}
                    </div>
                    <span className="text-xs text-ink-soft">{formatDate(d.createdAt)}</span>
                  </div>
                  <p className="mt-2 text-sm text-ink-soft">{d.description}</p>
                  {d.resolutionNotes && (
                    <p className="mt-2 rounded-lg bg-bg px-3.5 py-2.5 text-xs text-ink-soft">
                      <strong className="text-ink">Resolution notes:</strong> {d.resolutionNotes}
                    </p>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          <Card>
            <CardHeader><h3 className="font-semibold text-ink">Properties</h3></CardHeader>
            <CardBody className="space-y-2.5 text-sm">
              <PropertyRow icon={Building2} label="Contact person" value={customer.contactPerson || "—"} />
              <PropertyRow icon={Phone} label="Phone" value={customer.phone || "Not added yet"} />
              {customer.email && <PropertyRow icon={Mail} label="Email" value={customer.email} />}
              {customer.gstin && <PropertyRow icon={Hash} label="GSTIN" value={customer.gstin} />}
              {customer.billingAddress && <PropertyRow icon={MapPin} label="Billing address" value={customer.billingAddress} />}
              <PropertyRow icon={CreditCard} label="Credit limit" value={customer.creditLimit != null ? formatINR(customer.creditLimit) : "No limit set"} />
              <PropertyRow icon={Clock} label="Customer since" value={formatDate(customer.createdAt)} />
              {customer.creditLimit != null && customer.totals.totalOutstanding > customer.creditLimit && (
                <Badge tone="error">Over credit limit</Badge>
              )}
              {customer.creditLimit != null &&
                customer.totals.totalOutstanding <= customer.creditLimit &&
                customer.totals.totalOutstanding >= customer.creditLimit * 0.8 && (
                  <Badge tone="warning">
                    Approaching credit limit ({Math.round((customer.totals.totalOutstanding / customer.creditLimit) * 100)}%
                    used) — review before extending more credit
                  </Badge>
                )}
              {customer.notes && <p className="mt-2 rounded-lg bg-bg px-3 py-2 text-xs text-ink-soft">{customer.notes}</p>}
            </CardBody>
          </Card>

          {customDefs.length > 0 && (
            <Card>
              <CardHeader><h3 className="font-semibold text-ink">Your fields</h3></CardHeader>
              <CardBody>
                <CustomFieldList defs={customDefs} values={customer.customFields ?? {}} />
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader><h3 className="font-semibold text-ink">Account Health</h3></CardHeader>
            <CardBody className="space-y-3">
              <RiskScoreExplain score={customer.riskScore} tier={customer.riskTier} factors={customer.riskFactors} />
              {canAct && (
                <div className="pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full"
                    onClick={sendReminderNow}
                    disabled={sendingReminder || remindersEnabled === false}
                    title={remindersEnabled === false ? "Reminders are turned off for this organization — see Dashboard → Reminders" : undefined}
                  >
                    {sendingReminder ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send reminder now"}
                  </Button>
                  {remindersEnabled === false && <p className="mt-1.5 text-xs text-warning">Reminders are turned off for this organization.</p>}
                  {reminderResult && <p className="mt-1.5 text-xs text-ink-soft">{reminderResult}</p>}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader><h3 className="font-semibold text-ink">Payment Behaviour</h3></CardHeader>
            <CardBody className="space-y-2">
              {customer.paymentBehaviour === null ? (
                <div className="space-y-2 text-sm text-ink-soft">
                  <p>Payment behaviour insights are a Growth-plan feature.</p>
                  <Button href="/dashboard/billing" size="sm">Upgrade Plan</Button>
                </div>
              ) : customer.paymentBehaviour.settledInvoiceCount === 0 ? (
                <p className="text-sm text-ink-soft">Not enough paid invoices yet to build a profile.</p>
              ) : (
                <>
                  <p className="text-sm text-ink">
                    {customer.paymentBehaviour.avgPaymentDelayDays === null
                      ? "No payment-delay data yet."
                      : customer.paymentBehaviour.avgPaymentDelayDays <= 0
                      ? `Usually pays ${Math.abs(customer.paymentBehaviour.avgPaymentDelayDays)} day(s) before the due date.`
                      : `Usually pays ${customer.paymentBehaviour.avgPaymentDelayDays} day(s) after the due date.`}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-bg px-3 py-2">
                      <p className="text-ink-soft">On-time rate</p>
                      <p className="font-semibold text-ink">
                        {customer.paymentBehaviour.onTimeRate ?? "—"}
                        {customer.paymentBehaviour.onTimeRate !== null && "%"}
                      </p>
                    </div>
                    <div className="rounded-lg bg-bg px-3 py-2">
                      <p className="text-ink-soft">Promise-kept rate</p>
                      <p className="font-semibold text-ink">
                        {customer.paymentBehaviour.promiseCount === 0
                          ? "No promises yet"
                          : `${customer.paymentBehaviour.promiseKeptRate}%`}
                      </p>
                    </div>
                  </div>
                  <Badge
                    tone={
                      customer.paymentBehaviour.trend === "IMPROVING"
                        ? "success"
                        : customer.paymentBehaviour.trend === "WORSENING"
                        ? "error"
                        : "neutral"
                    }
                  >
                    {customer.paymentBehaviour.trend === "IMPROVING"
                      ? "Trending: paying faster"
                      : customer.paymentBehaviour.trend === "WORSENING"
                      ? "Trending: paying slower"
                      : customer.paymentBehaviour.trend === "STEADY"
                      ? "Trending: steady"
                      : "Trend: not enough data yet"}
                  </Badge>
                </>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader><h3 className="font-semibold text-ink">Related Records</h3></CardHeader>
            <CardBody className="space-y-1">
              <RelatedLink label="Invoices" count={customer.invoices.length} onClick={() => setTab("Invoices")} />
              <RelatedLink label="Payments" count={customer.payments.length} onClick={() => setTab("Payments")} />
              <RelatedLink label="Follow-ups" count={customer.followUps.length} sub={pendingFollowUps.length > 0 ? `${pendingFollowUps.length} pending` : undefined} onClick={() => setTab("Follow-ups")} />
              <RelatedLink label="Disputes" count={customer.disputes.length} sub={openDisputes.length > 0 ? `${openDisputes.length} open` : undefined} onClick={() => setTab("Disputes")} />
            </CardBody>
          </Card>
        </div>
      </div>

      <EditCustomerModal
        open={editOpen}
        customerId={customer.id}
        customer={customer}
        onClose={() => setEditOpen(false)}
        onDone={load}
      />
      <NoteModal
        open={noteModal !== null}
        mode={noteModal ?? "NOTE"}
        customerId={customer.id}
        onClose={() => setNoteModal(null)}
        onDone={load}
      />
      <RecordPaymentModal
        open={paymentOpen}
        customerId={customer.id}
        openInvoices={openInvoices}
        onClose={() => setPaymentOpen(false)}
        onDone={load}
      />
    </div>
  );
}

function PropertyRow({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-ink-soft" />
      <div className="min-w-0">
        <p className="text-xs text-ink-soft">{label}</p>
        <p className="truncate text-sm text-ink">{value}</p>
      </div>
    </div>
  );
}

function QuickStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-3.5">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="mt-1 text-lg font-bold text-ink">{value}</p>
    </div>
  );
}

function RelatedLink({ label, count, sub, onClick }: { label: string; count: number; sub?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm hover:bg-bg">
      <span className="text-ink">{label}</span>
      <span className="flex items-center gap-2">
        {sub && <span className="text-xs text-warning">{sub}</span>}
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-bg px-1.5 text-xs font-semibold text-ink-soft">{count}</span>
      </span>
    </button>
  );
}
