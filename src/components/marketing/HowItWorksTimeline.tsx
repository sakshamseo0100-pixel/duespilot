"use client";

import { useState } from "react";
import {
  Upload,
  ListChecks,
  Target,
  BellRing,
  CalendarCheck2,
  ShieldAlert,
  Wallet,
  BarChart3,
  type LucideIcon,
} from "lucide-react";

type Step = {
  icon: LucideIcon;
  title: string;
  desc: string;
  bullets: string[];
};

const STEPS: Step[] = [
  {
    icon: Upload,
    title: "Upload Your Invoices",
    desc: "Bring your outstanding invoices in, however you track them today.",
    bullets: [
      "Import invoices using Excel/CSV",
      "Organise customer-wise outstanding invoices",
      "Capture invoice amounts, due dates and payment terms",
      "Validate duplicate and incomplete records",
    ],
  },
  {
    icon: ListChecks,
    title: "Organize Receivables",
    desc: "Every invoice sorted into a clear, structured picture of what's owed.",
    bullets: [
      "View customer-wise outstanding balances",
      "Categorise invoices by ageing",
      "Identify overdue invoices",
      "Monitor partial and unpaid invoices",
    ],
  },
  {
    icon: Target,
    title: "Prioritize Follow-ups",
    desc: "Know exactly who to chase first, and why.",
    bullets: [
      "Identify high-value overdue accounts",
      "Generate daily collection worklists",
      "Assign follow-up responsibilities",
      "Prioritise accounts based on overdue value and risk",
    ],
  },
  {
    icon: BellRing,
    title: "Automated Payment Reminders",
    desc: "Consistent, documented follow-up without manual chasing.",
    bullets: [
      "Send payment reminders through supported channels",
      "Use WhatsApp and email templates where configured",
      "Personalise reminders with invoice details",
      "Maintain communication history",
    ],
  },
  {
    icon: CalendarCheck2,
    title: "Track Customer Commitments",
    desc: "Turn \"I'll pay by Friday\" into a tracked, accountable promise.",
    bullets: [
      "Record promised payment dates",
      "Track expected payment amounts",
      "Identify missed payment commitments",
      "Schedule the next follow-up",
    ],
  },
  {
    icon: ShieldAlert,
    title: "Resolve Payment Disputes",
    desc: "Disputes logged and owned, not lost in someone's inbox.",
    bullets: [
      "Record invoice disputes",
      "Categorise payment blockers",
      "Assign issues to responsible departments",
      "Track resolution progress",
    ],
  },
  {
    icon: Wallet,
    title: "Verify and Update Payments",
    desc: "Full and partial payments recorded against the right invoice.",
    bullets: [
      "Record full and partial payments",
      "Update outstanding balances",
      "Reconcile payment records",
      "Maintain payment history",
    ],
  },
  {
    icon: BarChart3,
    title: "Monitor Collection Performance",
    desc: "See the trend, not just today's snapshot.",
    bullets: [
      "View collection reports",
      "Monitor overdue receivables",
      "Analyse customer payment behaviour",
      "Track collection performance and trends",
    ],
  },
];

export function HowItWorksTimeline() {
  const [active, setActive] = useState(0);
  const step = STEPS[active];

  return (
    <div>
      {/* Desktop: horizontal connected timeline */}
      <div className="hidden lg:block">
        <div className="relative grid grid-cols-8 gap-2">
          <div className="absolute left-0 right-0 top-5 h-px bg-border" aria-hidden />
          {STEPS.map((s, idx) => {
            const isActive = idx === active;
            return (
              <button
                key={s.title}
                onClick={() => setActive(idx)}
                className="group relative flex flex-col items-center text-center"
              >
                <span
                  className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors ${
                    isActive
                      ? "border-blue bg-blue text-white"
                      : "border-border bg-white text-ink-soft group-hover:border-blue/50"
                  }`}
                >
                  {idx + 1}
                </span>
                <span
                  className={`mt-2 text-xs font-medium leading-tight transition-colors ${
                    isActive ? "text-blue" : "text-ink-soft group-hover:text-ink"
                  }`}
                >
                  {s.title}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-10 rounded-2xl border border-border bg-bg/40 p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-light text-blue">
              <step.icon className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue">Step {active + 1} of {STEPS.length}</p>
              <h3 className="mt-1 text-xl font-bold text-navy">{step.title}</h3>
              <p className="mt-1 text-sm text-ink-soft">{step.desc}</p>
            </div>
          </div>
          <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {step.bullets.map((b) => (
              <li key={b} className="flex items-start gap-2 text-sm text-ink">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal" />
                {b}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Mobile / tablet: vertical timeline, all steps expanded */}
      <div className="space-y-5 lg:hidden">
        {STEPS.map((s, idx) => (
          <div key={s.title} className="relative flex gap-4">
            <div className="flex flex-col items-center">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-blue bg-blue text-sm font-bold text-white">
                {idx + 1}
              </span>
              {idx < STEPS.length - 1 && <span className="mt-1 w-px flex-1 bg-border" aria-hidden />}
            </div>
            <div className="pb-5">
              <div className="flex items-center gap-2">
                <s.icon className="h-4 w-4 text-blue" />
                <h3 className="font-semibold text-navy">{s.title}</h3>
              </div>
              <p className="mt-1 text-sm text-ink-soft">{s.desc}</p>
              <ul className="mt-2.5 space-y-1.5">
                {s.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2 text-xs text-ink">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-teal" />
                    {b}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
