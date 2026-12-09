"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft, Mail, Phone, MapPin } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { InvoiceStatusBadge } from "@/components/ui/Badge";
import { formatINR, formatDate } from "@/lib/utils";
import { customers, customerSummary, outstandingOf } from "@/lib/mock-data";
import { useDashboardData } from "@/components/dashboard/DashboardDataContext";
import { notFound } from "next/navigation";

export default function CustomerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { invoices, payments, followUps } = useDashboardData();
  const customer = customers.find((c) => c.id === id);
  if (!customer) notFound();

  const summary = customerSummary(id);
  const custInvoices = invoices.filter((i) => i.customerId === id);
  const custPayments = payments.filter((p) => p.customerId === id);
  const custFollowUps = followUps.filter((f) => f.customerId === id);

  return (
    <div className="space-y-6">
      <Link href="/dashboard/customers" className="inline-flex items-center gap-1 text-sm font-medium text-blue hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Customers
      </Link>

      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-navy">{customer.company}</h2>
            <p className="text-sm text-ink-soft">{customer.industry} &middot; Net {customer.paymentTermsDays} terms</p>
          </div>
          <div className="flex gap-6 text-right">
            <div>
              <p className="text-xs text-ink-soft">Outstanding</p>
              <p className="text-lg font-bold text-ink">{formatINR(summary.outstanding)}</p>
            </div>
            <div>
              <p className="text-xs text-ink-soft">Overdue</p>
              <p className="text-lg font-bold text-error">{formatINR(summary.overdue)}</p>
            </div>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <InfoRow icon={Mail} value={customer.email} />
          <InfoRow icon={Phone} value={customer.phone} />
          <InfoRow icon={MapPin} value={customer.city} />
        </div>
        {customer.notes && (
          <p className="mt-4 rounded-lg bg-bg px-3.5 py-2.5 text-xs text-ink-soft">{customer.notes}</p>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h3 className="font-semibold text-ink">Invoice History</h3>
          </CardHeader>
          <CardBody className="space-y-3">
            {custInvoices.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
                <div>
                  <p className="text-sm font-medium text-ink">{inv.invoiceNumber}</p>
                  <p className="text-xs text-ink-soft">Due {formatDate(inv.dueDate)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-ink">{formatINR(outstandingOf(inv))}</p>
                  <InvoiceStatusBadge status={inv.status} />
                </div>
              </div>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="font-semibold text-ink">Payment History</h3>
          </CardHeader>
          <CardBody className="space-y-3">
            {custPayments.length === 0 && <p className="text-sm text-ink-soft">No payments recorded yet.</p>}
            {custPayments.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
                <div>
                  <p className="text-sm font-medium text-ink">{p.referenceNumber}</p>
                  <p className="text-xs text-ink-soft">{formatDate(p.date)} &middot; {p.method}</p>
                </div>
                <p className="text-sm font-semibold text-success">{formatINR(p.amount)}</p>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <h3 className="font-semibold text-ink">Follow-up History</h3>
        </CardHeader>
        <CardBody className="space-y-3">
          {custFollowUps.length === 0 && <p className="text-sm text-ink-soft">No follow-ups logged for this customer.</p>}
          {custFollowUps.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
              <div>
                <p className="text-sm text-ink">{f.channel} &middot; {f.status}</p>
                <p className="text-xs text-ink-soft">{f.nextAction}</p>
              </div>
              <span className="text-xs text-ink-soft">{formatDate(f.lastContact)}</span>
            </div>
          ))}
        </CardBody>
      </Card>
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
