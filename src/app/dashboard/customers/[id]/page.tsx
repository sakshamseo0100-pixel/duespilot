"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Mail, Phone, MapPin, Loader2 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge, InvoiceStatusBadge, type InvoiceEffectiveStatus } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { formatINR, formatDate } from "@/lib/utils";
import { api, ApiError, type RiskTier, type RiskBreakdown, type ReminderSettings } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";
import { notFound } from "next/navigation";

const RISK_TONE: Record<RiskTier, "success" | "warning" | "error"> = {
  LOW: "success",
  MEDIUM: "warning",
  HIGH: "error",
};
const CAN_MANAGE = ["OWNER", "ADMIN", "FINANCE_MANAGER"];

type CustomerDetail = {
  id: string;
  businessName: string;
  contactPerson: string;
  phone: string;
  email: string | null;
  city: string | null;
  industry: string | null;
  paymentTermsDays: number;
  creditLimit: number | null;
  notes: string | null;
  invoices: { id: string; invoiceNumber: string; dueDate: string; outstanding: number; status: InvoiceEffectiveStatus }[];
  payments: { id: string; referenceNumber: string | null; paymentDate: string; method: string; amount: number }[];
  followUps: { id: string; channel: string; status: string; nextAction: string | null; lastContactAt: string | null }[];
  disputes: { id: string; category: string; status: string; description: string; createdAt: string }[];
  totals: { totalInvoiced: number; totalOutstanding: number; totalOverdue: number };
  riskScore: number;
  riskTier: RiskTier;
  riskBreakdown: RiskBreakdown;
};

export default function CustomerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const session = useSession();
  const canManage = CAN_MANAGE.includes(session.role);
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [creditLimitInput, setCreditLimitInput] = useState("");
  const [editingLimit, setEditingLimit] = useState(false);
  const [savingLimit, setSavingLimit] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [reminderResult, setReminderResult] = useState<string | null>(null);
  const [remindersEnabled, setRemindersEnabled] = useState<boolean | null>(null);

  function load() {
    api
      .get<CustomerDetail>(`/api/customers/${id}`)
      .then((c) => { setCustomer(c); setCreditLimitInput(c.creditLimit != null ? String(c.creditLimit) : ""); })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load customer."))
      .finally(() => setLoading(false));
    api
      .get<ReminderSettings>("/api/org/reminder-settings")
      .then((s) => setRemindersEnabled(s.remindersEmailEnabled))
      .catch(() => setRemindersEnabled(null));
  }
  useEffect(load, [id]);

  async function saveCreditLimit() {
    setSavingLimit(true);
    try {
      const updated = await api.patch<{ creditLimit: number | null }>(`/api/customers/${id}`, {
        creditLimit: creditLimitInput === "" ? null : Number(creditLimitInput),
      });
      setCustomer((c) => (c ? { ...c, creditLimit: updated.creditLimit } : c));
      setEditingLimit(false);
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "Could not save credit limit.");
    } finally {
      setSavingLimit(false);
    }
  }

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

  return (
    <div className="space-y-6">
      <Link href="/dashboard/customers" className="inline-flex items-center gap-1 text-sm font-medium text-blue hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Customers
      </Link>

      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-navy">{customer.businessName}</h2>
            <p className="text-sm text-ink-soft">{customer.industry ?? "—"} &middot; Net {customer.paymentTermsDays} terms</p>
          </div>
          <div className="flex gap-6 text-right">
            <div>
              <p className="text-xs text-ink-soft">Outstanding</p>
              <p className="text-lg font-bold text-ink">{formatINR(customer.totals.totalOutstanding)}</p>
            </div>
            <div>
              <p className="text-xs text-ink-soft">Overdue</p>
              <p className="text-lg font-bold text-error">{formatINR(customer.totals.totalOverdue)}</p>
            </div>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {customer.email && <InfoRow icon={Mail} value={customer.email} />}
          <InfoRow icon={Phone} value={customer.phone} />
          {customer.city && <InfoRow icon={MapPin} value={customer.city} />}
        </div>
        {customer.notes && (
          <p className="mt-4 rounded-lg bg-bg px-3.5 py-2.5 text-xs text-ink-soft">{customer.notes}</p>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><h3 className="font-semibold text-ink">Credit Control</h3></CardHeader>
          <CardBody>
            {!editingLimit ? (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-ink-soft">Credit limit</p>
                  <p className="text-lg font-semibold text-ink">
                    {customer.creditLimit != null ? formatINR(customer.creditLimit) : "No limit set"}
                  </p>
                  {customer.creditLimit != null && customer.totals.totalOutstanding > customer.creditLimit && (
                    <Badge tone="error" className="mt-1">Over credit limit</Badge>
                  )}
                </div>
                {canManage && (
                  <Button variant="outline" size="sm" onClick={() => setEditingLimit(true)}>Edit</Button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  value={creditLimitInput}
                  onChange={(e) => setCreditLimitInput(e.target.value)}
                  placeholder="No limit"
                  className="w-40 rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
                />
                <Button size="sm" onClick={saveCreditLimit} disabled={savingLimit}>
                  {savingLimit ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setEditingLimit(false)}>Cancel</Button>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <h3 className="font-semibold text-ink">Payment Risk Score</h3>
            <Badge tone={RISK_TONE[customer.riskTier]}>{customer.riskTier} &middot; {customer.riskScore}/100</Badge>
          </CardHeader>
          <CardBody className="space-y-2">
            <p className="text-xs text-ink-soft">
              Rule-based, not AI — computed live from this customer&rsquo;s own payment history. Every input below is
              what drives the score.
            </p>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex justify-between border-b border-border py-1"><dt className="text-ink-soft">Paid late ratio</dt><dd className="font-medium text-ink">{Math.round(customer.riskBreakdown.paidLateRatio * 100)}%</dd></div>
              <div className="flex justify-between border-b border-border py-1"><dt className="text-ink-soft">Avg days overdue</dt><dd className="font-medium text-ink">{customer.riskBreakdown.avgDaysOverdue}</dd></div>
              <div className="flex justify-between border-b border-border py-1"><dt className="text-ink-soft">Overdue invoices</dt><dd className="font-medium text-ink">{customer.riskBreakdown.overdueInvoiceCount}</dd></div>
              <div className="flex justify-between border-b border-border py-1"><dt className="text-ink-soft">Broken promises</dt><dd className="font-medium text-ink">{customer.riskBreakdown.brokenPromiseCount}</dd></div>
              {customer.riskBreakdown.creditUtilization !== null && (
                <div className="flex justify-between border-b border-border py-1 col-span-2"><dt className="text-ink-soft">Credit utilization</dt><dd className="font-medium text-ink">{Math.round(customer.riskBreakdown.creditUtilization * 100)}%</dd></div>
              )}
            </dl>
            {canManage && (
              <div className="pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={sendReminderNow}
                  disabled={sendingReminder || remindersEnabled === false}
                  title={remindersEnabled === false ? "Reminders are turned off for this organization — see Dashboard → Reminders" : undefined}
                >
                  {sendingReminder ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send reminder now"}
                </Button>
                {remindersEnabled === false && (
                  <p className="mt-1.5 text-xs text-warning">Reminders are turned off for this organization.</p>
                )}
                {reminderResult && <p className="mt-1.5 text-xs text-ink-soft">{reminderResult}</p>}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><h3 className="font-semibold text-ink">Invoice History</h3></CardHeader>
          <CardBody className="space-y-3">
            {customer.invoices.length === 0 && <p className="text-sm text-ink-soft">No invoices yet.</p>}
            {customer.invoices.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
                <div>
                  <p className="text-sm font-medium text-ink">{inv.invoiceNumber}</p>
                  <p className="text-xs text-ink-soft">Due {formatDate(inv.dueDate)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-ink">{formatINR(inv.outstanding)}</p>
                  <InvoiceStatusBadge status={inv.status} />
                </div>
              </div>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader><h3 className="font-semibold text-ink">Payment History</h3></CardHeader>
          <CardBody className="space-y-3">
            {customer.payments.length === 0 && <p className="text-sm text-ink-soft">No payments recorded yet.</p>}
            {customer.payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
                <div>
                  <p className="text-sm font-medium text-ink">{p.referenceNumber ?? "—"}</p>
                  <p className="text-xs text-ink-soft">{formatDate(p.paymentDate)} &middot; {p.method}</p>
                </div>
                <p className="text-sm font-semibold text-success">{formatINR(p.amount)}</p>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><h3 className="font-semibold text-ink">Follow-up History</h3></CardHeader>
          <CardBody className="space-y-3">
            {customer.followUps.length === 0 && <p className="text-sm text-ink-soft">No follow-ups logged.</p>}
            {customer.followUps.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
                <div>
                  <p className="text-sm text-ink">{f.channel} &middot; {f.status.replace(/_/g, " ")}</p>
                  <p className="text-xs text-ink-soft">{f.nextAction ?? "—"}</p>
                </div>
                <span className="text-xs text-ink-soft">{f.lastContactAt ? formatDate(f.lastContactAt) : "—"}</span>
              </div>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader><h3 className="font-semibold text-ink">Dispute History</h3></CardHeader>
          <CardBody className="space-y-3">
            {customer.disputes.length === 0 && <p className="text-sm text-ink-soft">No disputes raised.</p>}
            {customer.disputes.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
                <div>
                  <p className="text-sm text-ink">{d.category.replace(/_/g, " ")} &middot; {d.status.replace(/_/g, " ")}</p>
                  <p className="max-w-xs truncate text-xs text-ink-soft">{d.description}</p>
                </div>
                <span className="text-xs text-ink-soft">{formatDate(d.createdAt)}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function InfoRow({ icon: Icon, value }: { icon: React.ComponentType<{ className?: string }>; value: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-ink-soft">
      <Icon className="h-4 w-4 shrink-0" /> {value}
    </div>
  );
}
