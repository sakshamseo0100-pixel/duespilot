"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";

const INDUSTRIES = [
  "Manufacturer",
  "Industrial Distributor",
  "Electrical Equipment Supplier",
  "Packaging Manufacturer",
  "Auto Component Supplier",
  "Industrial Machinery Distributor",
  "B2B Wholesaler",
  "Building Material Supplier",
  "Other",
];
const INVOICE_VOLUMES = ["Under 50", "50–150", "150–500", "500–1,000", "1,000+"];
const OUTSTANDING_RANGES = [
  "Under ₹10 lakh",
  "₹10–50 lakh",
  "₹50 lakh – ₹1 crore",
  "₹1–5 crore",
  "Above ₹5 crore",
];
const ACCOUNTING_SOFTWARE = ["Tally", "Zoho Books", "Busy", "Marg", "Excel only", "Other / None"];
const CONTACT_METHODS = ["Phone Call", "WhatsApp", "Email"];

const WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "";

type FormState = "idle" | "submitting" | "success" | "error";

export function DemoRequestForm() {
  const [state, setState] = useState<FormState>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [touched, setTouched] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === "submitting" || state === "success") return; // prevent duplicate submits
    setTouched(true);

    const form = e.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const data = Object.fromEntries(new FormData(form).entries());
    setState("submitting");
    setErrorMsg("");

    try {
      const res = await fetch("/api/demo-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Something went wrong. Please try again.");
      }
      setState("success");
      // GA4 / GTM conversion event — fires only if gtag/dataLayer is configured.
      if (typeof window !== "undefined") {
        const w = window as unknown as { gtag?: (...args: unknown[]) => void; dataLayer?: unknown[] };
        w.gtag?.("event", "demo_request_submitted");
        w.dataLayer?.push({ event: "demo_request_submitted" });
      }
    } catch (err) {
      setState("error");
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  }

  if (state === "success") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-teal/30 bg-teal-light/60 p-10 text-center">
        <CheckCircle2 className="h-10 w-10 text-teal" />
        <h3 className="text-lg font-bold text-navy">Thanks — your demo request is in.</h3>
        <p className="max-w-sm text-sm text-ink-soft">
          Our team will reach out within one business day using your preferred contact method to
          schedule your free demo.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate={false} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Full name" name="fullName" required />
        <Field label="Business name" name="businessName" required />
        <Field label="Business email" name="businessEmail" type="email" required />
        <Field label="Phone number" name="phone" type="tel" required defaultValue="+91 " pattern="^(\+91[\s-]?)?[6-9]\d{9}$" helper="Indian mobile number, with or without +91" />
        <SelectField label="Industry" name="industry" options={INDUSTRIES} required />
        <Field label="City" name="city" required />
        <SelectField label="Monthly invoice volume" name="monthlyInvoiceVolume" options={INVOICE_VOLUMES} required />
        <SelectField label="Estimated outstanding receivables" name="estimatedOutstanding" options={OUTSTANDING_RANGES} required />
        <SelectField label="Current accounting software" name="currentAccountingSoftware" options={ACCOUNTING_SOFTWARE} required />
        <SelectField label="Preferred contact method" name="preferredContactMethod" options={CONTACT_METHODS} required />
      </div>
      <Field
        label="Main payment-management challenge"
        name="mainChallenge"
        as="textarea"
        required
        helper="E.g. manual follow-ups, no visibility into overdue customers, payment disputes..."
      />
      <Field label="Additional message (optional)" name="message" as="textarea" />

      {state === "error" && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-error">{errorMsg}</p>
      )}

      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={state === "submitting"}>
        {state === "submitting" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Submitting...
          </>
        ) : (
          "Request My Free Demo"
        )}
      </Button>
      {touched && <p className="text-xs text-ink-soft">Fields marked required must be completed before submitting.</p>}

      {WHATSAPP_NUMBER ? (
        <a
          href={`https://wa.me/${WHATSAPP_NUMBER}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-fit items-center gap-2 rounded-lg border border-teal/30 bg-teal-light/60 px-4 py-2.5 text-sm font-semibold text-teal"
        >
          <MessageCircle className="h-4 w-4" /> Or message us on WhatsApp
        </a>
      ) : (
        <p className="flex w-fit items-center gap-2 rounded-lg border border-border bg-bg px-4 py-2.5 text-xs text-ink-soft">
          <MessageCircle className="h-4 w-4" /> WhatsApp contact coming soon — number to be configured
          (NEXT_PUBLIC_WHATSAPP_NUMBER).
        </p>
      )}
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  as,
  helper,
  defaultValue,
  pattern,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  as?: "textarea";
  helper?: string;
  defaultValue?: string;
  pattern?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-ink">
        {label} {required && <span className="text-error">*</span>}
      </span>
      {as === "textarea" ? (
        <textarea
          name={name}
          required={required}
          rows={3}
          className="mt-1.5 w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
        />
      ) : (
        <input
          name={name}
          type={type}
          required={required}
          defaultValue={defaultValue}
          pattern={pattern}
          className="mt-1.5 w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
        />
      )}
      {helper && <span className="mt-1 block text-xs text-ink-soft">{helper}</span>}
    </label>
  );
}

function SelectField({
  label,
  name,
  options,
  required,
}: {
  label: string;
  name: string;
  options: string[];
  required?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-ink">
        {label} {required && <span className="text-error">*</span>}
      </span>
      <select
        name={name}
        required={required}
        defaultValue=""
        className="mt-1.5 w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
      >
        <option value="" disabled>
          Select...
        </option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}
