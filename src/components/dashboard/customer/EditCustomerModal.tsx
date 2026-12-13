"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/api-client";
import { CustomFieldInputs, useCustomFields } from "@/components/dashboard/CustomFieldInputs";

export type EditableCustomer = {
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
  customFields?: Record<string, string | null>;
};

export function EditCustomerModal({
  open,
  customerId,
  customer,
  onClose,
  onDone,
}: {
  open: boolean;
  customerId: string;
  customer: EditableCustomer | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [form, setForm] = useState<EditableCustomer | null>(customer);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const { defs: customDefs } = useCustomFields("CUSTOMER");

  // Custom field values live on form.customFields rather than their own
  // state, so re-syncing the form on open still only calls setState once —
  // a second setState call here would trip the no-cascading-renders lint
  // rule the rest of this codebase avoids via this same pattern.
  useEffect(() => {
    if (open) setForm(customer);
  }, [open, customer]);

  if (!form) return null;

  function set<K extends keyof EditableCustomer>(key: K, value: EditableCustomer[K]) {
    setForm((f) => (f ? { ...f, [key]: value } : f));
  }

  const customValues = Object.fromEntries(
    Object.entries(form.customFields ?? {}).map(([k, v]) => [k, v ?? ""])
  );
  function setCustomValue(key: string, value: string) {
    setForm((f) => (f ? { ...f, customFields: { ...(f.customFields ?? {}), [key]: value } } : f));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      await api.patch(`/api/customers/${customerId}`, {
        businessName: form.businessName,
        contactPerson: form.contactPerson,
        phone: form.phone,
        email: form.email ?? "",
        gstin: form.gstin ?? "",
        billingAddress: form.billingAddress ?? "",
        city: form.city ?? "",
        industry: form.industry ?? "",
        paymentTermsDays: form.paymentTermsDays,
        creditLimit: form.creditLimit,
        notes: form.notes ?? "",
        customFields: customValues,
      });
      onClose();
      onDone();
    } catch (err) {
      if (err instanceof ApiError) { setError(err.message); setFieldErrors(err.fields ?? {}); }
      else setError("Could not save changes.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Edit Customer">
      <form className="space-y-4" onSubmit={submit}>
        <div className="grid grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium text-ink">Business name</span>
            <input
              value={form.businessName}
              onChange={(e) => set("businessName", e.target.value)}
              required
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Contact person</span>
            <input
              value={form.contactPerson}
              onChange={(e) => set("contactPerson", e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium text-ink">Phone</span>
            <input
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Email</span>
            <input
              value={form.email ?? ""}
              onChange={(e) => set("email", e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium text-ink">City</span>
            <input
              value={form.city ?? ""}
              onChange={(e) => set("city", e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Industry</span>
            <input
              value={form.industry ?? ""}
              onChange={(e) => set("industry", e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
        </div>
        <label className="block text-sm">
          <span className="font-medium text-ink">Billing address</span>
          <input
            value={form.billingAddress ?? ""}
            onChange={(e) => set("billingAddress", e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">GSTIN</span>
          <input
            value={form.gstin ?? ""}
            onChange={(e) => set("gstin", e.target.value.toUpperCase())}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium text-ink">Payment terms (days)</span>
            <input
              type="number"
              min={0}
              value={form.paymentTermsDays}
              onChange={(e) => set("paymentTermsDays", Number(e.target.value) || 0)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Credit limit</span>
            <input
              type="number"
              min={0}
              value={form.creditLimit ?? ""}
              placeholder="No limit"
              onChange={(e) => set("creditLimit", e.target.value === "" ? null : Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
        </div>
        <label className="block text-sm">
          <span className="font-medium text-ink">Internal notes</span>
          <textarea
            value={form.notes ?? ""}
            onChange={(e) => set("notes", e.target.value)}
            rows={3}
            className="mt-1.5 w-full resize-none rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <CustomFieldInputs
          defs={customDefs}
          values={customValues}
          errors={fieldErrors}
          onChange={setCustomValue}
        />
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Changes"}
        </Button>
      </form>
    </Modal>
  );
}
