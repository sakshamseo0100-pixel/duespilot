"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, Plus, Loader2, Upload, ListPlus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { formatINR } from "@/lib/utils";
import { RiskScorePopover } from "@/components/dashboard/RiskScoreExplain";
import { CustomFieldInputs, useCustomFields } from "@/components/dashboard/CustomFieldInputs";
import { FilterBar } from "@/components/dashboard/FilterBar";
import { applyRules, buildFilterableFields, type FilterRule, type FilterableField } from "@/lib/filters";
import { api, ApiError, type CustomerRow, type RiskTier } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";
import { LimitReachedModal, isLimitOrAiError } from "@/components/dashboard/LimitReachedModal";
import { FeatureTip } from "@/components/dashboard/onboarding/FeatureTip";

const RISK_TONE: Record<RiskTier, "success" | "warning" | "error"> = {
  LOW: "success",
  MEDIUM: "warning",
  HIGH: "error",
};

const CAN_WRITE_ROLES = ["OWNER", "ADMIN", "FINANCE_MANAGER", "ACCOUNTS_EXECUTIVE"];

export default function CustomersPage() {
  const session = useSession();
  const canWrite = CAN_WRITE_ROLES.includes(session.role);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [rules, setRules] = useState<FilterRule[]>([]);
  const { defs: customDefs } = useCustomFields("CUSTOMER");
  const [planAllowsViews, setPlanAllowsViews] = useState(false);

  useEffect(() => {
    api
      .get<{ canManage: boolean }>("/api/custom-fields?entity=CUSTOMER")
      .then((r) => setPlanAllowsViews(r.canManage))
      .catch(() => setPlanAllowsViews(false));
  }, []);

  function load() {
    setLoading(true);
    api
      .get<CustomerRow[]>(`/api/customers${search ? `?search=${encodeURIComponent(search)}` : ""}`)
      .then(setCustomers)
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  // Built-in columns people actually filter customers by, alongside
  // whatever custom fields this organization has defined.
  const filterFields: FilterableField[] = useMemo(
    () =>
      buildFilterableFields(
        [
          { id: "city", label: "City", type: "TEXT", get: (r) => r.city },
          { id: "riskTier", label: "Risk", type: "SELECT", options: ["LOW", "MEDIUM", "HIGH"], get: (r) => r.riskTier },
          { id: "totalOutstanding", label: "Outstanding", type: "NUMBER", get: (r) => r.totalOutstanding },
          { id: "totalOverdue", label: "Overdue", type: "NUMBER", get: (r) => r.totalOverdue },
          { id: "paymentTermsDays", label: "Payment terms (days)", type: "NUMBER", get: (r) => r.paymentTermsDays },
          { id: "creditLimit", label: "Credit limit", type: "NUMBER", get: (r) => r.creditLimit },
        ],
        customDefs
      ),
    [customDefs]
  );

  const rows = useMemo(() => {
    const filtered = applyRules(
      customers as unknown as Record<string, unknown>[],
      rules,
      filterFields
    ) as unknown as CustomerRow[];
    return [...filtered].sort((a, b) => b.totalOutstanding - a.totalOutstanding);
  }, [customers, rules, filterFields]);

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="relative max-w-xs flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer or code..."
            className="w-full rounded-lg border border-border bg-surface text-ink py-2 pl-9 pr-3 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </div>

        <FilterBar
          entity="CUSTOMER"
          fields={filterFields}
          rules={rules}
          onChange={setRules}
          resultCount={rows.length}
          totalCount={customers.length}
          canSave={planAllowsViews}
        />

        <div className="flex shrink-0 items-center gap-2">
          {canWrite && (
            <Button variant="outline" size="sm" href="/dashboard/settings/custom-fields">
              <ListPlus className="h-4 w-4" /> Custom Fields
            </Button>
          )}
          {canWrite && (
            <Button variant="outline" size="sm" href="/dashboard/customers/import">
              <Upload className="h-4 w-4" /> Import
            </Button>
          )}
          {canWrite && (
            <FeatureTip tip="add_customer" message="Create a customer profile to organise their invoices and payment history.">
              <Button size="sm" onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" /> Add Customer
              </Button>
            </FeatureTip>
          )}
        </div>
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-border bg-bg/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">City</th>
              <th className="px-4 py-3">Payment Terms</th>
              <th className="px-4 py-3 text-right">Invoices</th>
              <th className="px-4 py-3 text-right">Overdue</th>
              <th className="px-4 py-3 text-right">Outstanding</th>
              <th className="px-4 py-3">Risk</th>
              {customDefs.map((f) => (
                <th key={f.key} className="px-4 py-3">{f.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={7 + customDefs.length} className="px-4 py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-ink-soft" /></td></tr>
            )}
            {!loading && rows.map((c) => (
              <tr key={c.id} className="border-b border-border last:border-0 hover:bg-bg/40">
                <td className="px-4 py-3">
                  <Link href={`/dashboard/customers/${c.id}`} className="font-medium text-blue hover:underline">
                    {c.businessName}
                  </Link>
                  <p className="text-xs text-ink-soft">{c.contactPerson} &middot; {c.code}</p>
                </td>
                <td className="px-4 py-3 text-ink-soft">{c.city ?? "—"}</td>
                <td className="px-4 py-3 text-ink-soft">Net {c.paymentTermsDays}</td>
                <td className="px-4 py-3 text-right text-ink">{c.invoiceCount}</td>
                <td className="px-4 py-3 text-right font-medium text-error">
                  {c.totalOverdue > 0 ? formatINR(c.totalOverdue) : "—"}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-ink">{formatINR(c.totalOutstanding)}</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1">
                    <Badge tone={RISK_TONE[c.riskTier]}>{c.riskTier} &middot; {c.riskScore}</Badge>
                    <RiskScorePopover score={c.riskScore} tier={c.riskTier} factors={c.riskFactors} customerName={c.businessName} />
                  </span>
                  {c.creditLimit != null && c.totalOutstanding > c.creditLimit && (
                    <p className="mt-1 text-xs font-medium text-error">Over credit limit</p>
                  )}
                </td>
                {customDefs.map((f) => (
                  <td key={f.key} className="px-4 py-3 text-ink-soft">{c.customFields?.[f.key] || "—"}</td>
                ))}
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={7 + customDefs.length} className="px-4 py-10 text-center text-sm text-ink-soft">No customers found.</td></tr>
            )}
          </tbody>
        </table>
      </Card>

      <AddCustomerModal open={addOpen} onClose={() => setAddOpen(false)} onDone={load} />
    </div>
  );
}

function AddCustomerModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [businessName, setBusinessName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [gstin, setGstin] = useState("");
  const [city, setCity] = useState("");
  const [paymentTermsDays, setPaymentTermsDays] = useState("30");
  const [creditLimit, setCreditLimit] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [limitError, setLimitError] = useState<ApiError | null>(null);
  const { defs: customDefs } = useCustomFields("CUSTOMER");
  const [customValues, setCustomValues] = useState<Record<string, string>>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      await api.post("/api/customers", {
        businessName, contactPerson, phone,
        email: email || undefined,
        gstin: gstin || undefined,
        city: city || undefined,
        paymentTermsDays: Number(paymentTermsDays) || 30,
        creditLimit: creditLimit ? Number(creditLimit) : undefined,
        customFields: customValues,
      });
      setBusinessName(""); setContactPerson(""); setPhone(""); setEmail(""); setGstin(""); setCity(""); setCreditLimit("");
      setCustomValues({});
      onClose();
      onDone();
    } catch (err) {
      if (isLimitOrAiError(err)) {
        onClose();
        setLimitError(err);
      } else if (err instanceof ApiError) { setError(err.message); setFieldErrors(err.fields ?? {}); }
      else setError("Could not create customer.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
    <LimitReachedModal error={limitError} onClose={() => setLimitError(null)} />
    <Modal open={open} onClose={onClose} title="Add Customer">
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-sm">
          <span className="font-medium text-ink">Business name</span>
          <input required value={businessName} onChange={(e) => setBusinessName(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20" />
          {fieldErrors.businessName && <p className="mt-1 text-xs text-error">{fieldErrors.businessName}</p>}
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium text-ink">Contact person</span>
            <input required value={contactPerson} onChange={(e) => setContactPerson(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20" />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Phone</span>
            <input required value={phone} onChange={(e) => setPhone(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20" />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium text-ink">Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20" />
            {fieldErrors.email && <p className="mt-1 text-xs text-error">{fieldErrors.email}</p>}
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">GSTIN (optional)</span>
            <input value={gstin} onChange={(e) => setGstin(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20" />
            {fieldErrors.gstin && <p className="mt-1 text-xs text-error">{fieldErrors.gstin}</p>}
          </label>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium text-ink">City</span>
            <input value={city} onChange={(e) => setCity(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20" />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Payment terms (days)</span>
            <input type="number" min={0} value={paymentTermsDays} onChange={(e) => setPaymentTermsDays(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20" />
          </label>
        </div>
        <label className="block text-sm">
          <span className="font-medium text-ink">Credit limit (optional)</span>
          <input type="number" min={0} value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)}
            placeholder="Leave blank for no limit"
            className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20" />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <CustomFieldInputs
          defs={customDefs}
          values={customValues}
          errors={fieldErrors}
          onChange={(k, v) => setCustomValues((p) => ({ ...p, [k]: v }))}
        />

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add Customer"}
        </Button>
      </form>
    </Modal>
    </>
  );
}
