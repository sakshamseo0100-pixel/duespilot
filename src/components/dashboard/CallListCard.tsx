"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Phone, MessageCircle, AlertTriangle, Loader2, ArrowRight } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { api } from "@/lib/api-client";
import { formatINR } from "@/lib/utils";

type CallRow = {
  customerId: string;
  businessName: string;
  contactPerson: string;
  phone: string;
  outstanding: number;
  overdueAmount: number;
  overdueCount: number;
  daysLate: number;
  promiseDate: string | null;
  promiseBroken: boolean;
  lastContactAt: string | null;
  lastChannel: string | null;
  lastNote: string | null;
};

type CallListResponse = {
  callList: CallRow[];
  stuckOver60: { amount: number; count: number };
  brokenPromiseCount: number;
};

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function daysAgo(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  return `${d}d ago`;
}

// wa.me wants digits only (country code + number, no "+", spaces or dashes).
function waDigits(phone: string) {
  return phone.replace(/\D/g, "");
}

function waMessage(c: CallRow) {
  const name = c.contactPerson || c.businessName;
  const invoiceNote = c.overdueCount > 1 ? ` across ${c.overdueCount} invoices` : "";
  return (
    `Hello ${name} 🙏, hope you are doing well! This is a gentle reminder that a payment of ` +
    `${formatINR(c.overdueAmount)}${invoiceNote} is currently pending at our end. ` +
    `It would be a great help if you could share an update on when this can be settled. ` +
    `Thank you so much for your time!`
  );
}

/**
 * "Who to call today" — the opening screen of the dashboard.
 *
 * Owners run collections from a phone in one hand, so the row carries
 * everything the call needs: who, how much, how late, the number to dial,
 * and what they said last time. Anyone who broke a promised payment date
 * sorts to the top — that is the list owners said they work from first.
 */
export function CallListCard() {
  const [data, setData] = useState<CallListResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<CallListResponse>("/api/dashboard/call-list")
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <Card>
        <CardBody className="flex items-center justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-ink-soft" />
        </CardBody>
      </Card>
    );
  }

  if (!data || data.callList.length === 0) {
    return (
      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Who to call today</h2></CardHeader>
        <CardBody>
          <p className="text-sm text-ink-soft">
            Nothing is overdue right now — there is nobody to chase. This list fills up on its own
            as bills pass their due date.
          </p>
        </CardBody>
      </Card>
    );
  }

  const { callList, stuckOver60, brokenPromiseCount } = data;

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-ink">Who to call today</h2>
          <p className="text-xs text-ink-soft">
            {brokenPromiseCount > 0
              ? `${brokenPromiseCount} broken promise${brokenPromiseCount > 1 ? "s" : ""} first, then the biggest overdue.`
              : "Ordered by how much is overdue."}
          </p>
        </div>
        {stuckOver60.amount > 0 && (
          <div className="rounded-lg border border-error/30 bg-red-50 px-3 py-1.5 text-right">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-error">Stuck over 60 days</p>
            <p className="text-lg font-bold text-error">{formatINR(stuckOver60.amount)}</p>
            <p className="text-[11px] text-ink-soft">across {stuckOver60.count} bill{stuckOver60.count > 1 ? "s" : ""}</p>
          </div>
        )}
      </CardHeader>
      <CardBody className="space-y-0 divide-y divide-border">
        {callList.map((c) => (
          <div key={c.customerId} className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/dashboard/customers/${c.customerId}`} className="font-semibold text-ink hover:text-blue">
                  {c.businessName}
                </Link>
                {c.promiseBroken && c.promiseDate && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-error">
                    <AlertTriangle className="h-3 w-3" />
                    Promised {shortDate(c.promiseDate)} — not received
                  </span>
                )}
              </div>
              <p className="text-xs text-ink-soft">
                {c.overdueCount} bill{c.overdueCount > 1 ? "s" : ""} · {c.daysLate} day{c.daysLate === 1 ? "" : "s"} late
                {c.lastContactAt && ` · last spoke ${daysAgo(c.lastContactAt)}${c.lastChannel ? ` (${c.lastChannel.toLowerCase().replace("_", " ")})` : ""}`}
                {c.lastNote && ` — ${c.lastNote}`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-right font-bold text-ink">{formatINR(c.overdueAmount)}</span>
              {c.phone ? (
                <div className="flex items-center gap-1.5">
                  <a
                    href={`tel:${c.phone.replace(/\s/g, "")}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-ink hover:border-blue/40 hover:bg-blue/5 hover:text-blue"
                    title={`Call ${c.contactPerson || c.businessName} on ${c.phone}`}
                    aria-label={`Call ${c.contactPerson || c.businessName}`}
                  >
                    <Phone className="h-4 w-4" />
                  </a>
                  <a
                    href={`https://wa.me/${waDigits(c.phone)}?text=${encodeURIComponent(waMessage(c))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-ink hover:border-success/40 hover:bg-success/10 hover:text-success"
                    title={`WhatsApp ${c.contactPerson || c.businessName} on ${c.phone}`}
                    aria-label={`WhatsApp ${c.contactPerson || c.businessName}`}
                  >
                    <MessageCircle className="h-4 w-4" />
                  </a>
                </div>
              ) : (
                <span className="text-xs text-ink-soft">No phone on file</span>
              )}
            </div>
          </div>
        ))}
        <div className="pt-3">
          <Link href="/dashboard/collections" className="inline-flex items-center gap-1 text-xs font-medium text-blue hover:underline">
            Open the full collections worklist <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </CardBody>
    </Card>
  );
}
