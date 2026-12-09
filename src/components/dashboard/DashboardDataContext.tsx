"use client";

import { createContext, useContext, useMemo, useState } from "react";
import {
  customers as initialCustomers,
  invoices as initialInvoices,
  followUps as initialFollowUps,
  disputes as initialDisputes,
  payments as initialPayments,
  outstandingOf,
  type Customer,
  type Invoice,
  type FollowUp,
  type Dispute,
  type PaymentRecord,
} from "@/lib/mock-data";

type DashboardData = {
  customers: Customer[];
  invoices: Invoice[];
  followUps: FollowUp[];
  disputes: Dispute[];
  payments: PaymentRecord[];
  recordPayment: (invoiceId: string, amount: number, method: PaymentRecord["method"], reference: string) => void;
  markInvoiceStatus: (invoiceId: string, status: Invoice["status"]) => void;
  updateFollowUpStatus: (followUpId: string, status: FollowUp["status"]) => void;
  updateDisputeStatus: (disputeId: string, status: Dispute["status"], resolutionNotes?: string) => void;
  addInvoice: (invoice: Invoice) => void;
};

const DashboardDataCtx = createContext<DashboardData | null>(null);

export function DashboardDataProvider({ children }: { children: React.ReactNode }) {
  const [invoices, setInvoices] = useState<Invoice[]>(initialInvoices);
  const [followUps, setFollowUps] = useState<FollowUp[]>(initialFollowUps);
  const [disputes, setDisputes] = useState<Dispute[]>(initialDisputes);
  const [payments, setPayments] = useState<PaymentRecord[]>(initialPayments);

  const value = useMemo<DashboardData>(
    () => ({
      customers: initialCustomers,
      invoices,
      followUps,
      disputes,
      payments,
      recordPayment: (invoiceId, amount, method, reference) => {
        setInvoices((prev) =>
          prev.map((inv) => {
            if (inv.id !== invoiceId) return inv;
            const newPaid = inv.paidAmount + amount;
            const status: Invoice["status"] = newPaid >= inv.amount ? "Paid" : "Partially Paid";
            return { ...inv, paidAmount: Math.min(newPaid, inv.amount), status };
          })
        );
        const invoice = invoices.find((i) => i.id === invoiceId);
        if (invoice) {
          setPayments((prev) => [
            {
              id: `PAY-${Date.now()}`,
              invoiceId,
              customerId: invoice.customerId,
              referenceNumber: reference || `MANUAL-${Date.now()}`,
              amount,
              date: new Date().toISOString().slice(0, 10),
              method,
              reconciled: true,
            },
            ...prev,
          ]);
        }
      },
      markInvoiceStatus: (invoiceId, status) => {
        setInvoices((prev) =>
          prev.map((inv) =>
            inv.id === invoiceId
              ? { ...inv, status, paidAmount: status === "Paid" ? inv.amount : inv.paidAmount }
              : inv
          )
        );
      },
      updateFollowUpStatus: (followUpId, status) => {
        setFollowUps((prev) => prev.map((f) => (f.id === followUpId ? { ...f, status } : f)));
      },
      updateDisputeStatus: (disputeId, status, resolutionNotes) => {
        setDisputes((prev) =>
          prev.map((d) => (d.id === disputeId ? { ...d, status, resolutionNotes: resolutionNotes ?? d.resolutionNotes } : d))
        );
      },
      addInvoice: (invoice) => {
        setInvoices((prev) => [invoice, ...prev]);
      },
    }),
    [invoices, followUps, disputes, payments]
  );

  return <DashboardDataCtx.Provider value={value}>{children}</DashboardDataCtx.Provider>;
}

export function useDashboardData() {
  const ctx = useContext(DashboardDataCtx);
  if (!ctx) throw new Error("useDashboardData must be used within DashboardDataProvider");
  return ctx;
}

export { outstandingOf };
