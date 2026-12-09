"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Mail, Phone, MapPin, Loader2 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { InvoiceStatusBadge, type InvoiceEffectiveStatus } from "@/components/ui/Badge";
import { formatINR, formatDate } from "@/lib/utils";
import { api, ApiError } from "@/lib/api-client";
import { notFound } from "next/navigation";

type CustomerDetail = {
  id: string;
  businessName: string;
  contactPerson: string;
  phone: string;
  email: string | null;
  city: string | null;
  industry: string | null;
  paymentTermsDays: number;
  notes: string | null;
  invoices: { id: string; invoiceNumber: string; dueDate: string; outstanding: number; status: InvoiceEffectiveStatus }[];
  payments: { id: string; referenceNumber: string | null; paymentDate: string; method: string; amount: number }[];
  followUps: { id: string; channel: string; status: string; nextAction: string | null; lastContactAt: string | null }[];
  disputes: { id: string; category: string; status: string; description: string; createdAt: string }[];
  totals: { totalInvoiced: number; totalOutstanding: number; totalOverdue: number };
};

export default function CustomerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<CustomerDetail>(`/api/customers/${id}`)
      .then(setCustomer)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load customer."))
      .finally(() => setLoading(false));
  }, [id]);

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
