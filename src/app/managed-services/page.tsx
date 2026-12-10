import type { Metadata } from "next";
import {
  ArrowRight,
  CheckCircle2,
  Upload,
  TrendingUp,
  CalendarClock,
  Send,
  MessageSquare,
  Wallet,
  RefreshCcw,
  FileWarning,
  FileBarChart,
  ClipboardCheck,
  XCircle,
} from "lucide-react";
import { Container, Section, Eyebrow } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Managed Receivables Services",
  description:
    "DuesPilot&rsquo;s managed receivables operations team supports invoice organisation, follow-up planning, approved reminders, reconciliation support and weekly reporting — alongside your own accounts team.",
};

const services = [
  { icon: Upload, title: "Invoice data organisation", desc: "Structuring and maintaining invoice records so they're always accurate and current." },
  { icon: TrendingUp, title: "Receivables ageing", desc: "Ongoing ageing analysis so overdue accounts are never a surprise." },
  { icon: CalendarClock, title: "Follow-up planning", desc: "A planned, prioritised follow-up calendar across your customer base." },
  { icon: Send, title: "Approved reminder execution", desc: "Reminders sent only against templates and schedules you've approved." },
  { icon: MessageSquare, title: "Customer response recording", desc: "Every customer reply and commitment logged against the invoice." },
  { icon: Wallet, title: "Payment update tracking", desc: "Payment confirmations from your team reflected promptly in the system." },
  { icon: RefreshCcw, title: "Reconciliation support", desc: "Assistance matching payments to invoices and flagging discrepancies." },
  { icon: FileWarning, title: "Dispute documentation", desc: "Disputes logged with category, detail and supporting documents." },
  { icon: FileBarChart, title: "Weekly reports", desc: "A concise weekly snapshot of outstanding, overdue and follow-up status." },
  { icon: ClipboardCheck, title: "Monthly reviews", desc: "A monthly review call covering trends, risk accounts and next steps." },
];

export default function ManagedServicesPage() {
  return (
    <>
      <Section className="bg-gradient-to-b from-teal-light/60 to-transparent pb-10 pt-16">
        <Container className="max-w-3xl text-center">
          <Eyebrow tone="teal">Receivables Operations</Eyebrow>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-navy sm:text-5xl">
            Your Extended Receivables Operations Team
          </h1>
          <p className="mt-5 text-lg text-ink-soft">
            DuesPilot supports businesses that need additional operational assistance managing
            outstanding invoices and payment follow-ups — working alongside your own accounts team,
            not instead of it.
          </p>
          <Button href="/contact" size="lg" className="mt-8">
            Discuss Managed Services <ArrowRight className="h-4 w-4" />
          </Button>
        </Container>
      </Section>

      <Section className="bg-white">
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="text-2xl font-bold text-navy sm:text-3xl">What&rsquo;s included</h2>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s, idx) => (
              <Card key={s.title} className="p-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-light text-teal">
                    <s.icon className="h-4.5 w-4.5" />
                  </span>
                  <span className="text-xs font-semibold text-ink-soft">{idx + 1}.</span>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-ink">{s.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">{s.desc}</p>
              </Card>
            ))}
          </div>
        </Container>
      </Section>

      <Section>
        <Container>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-7">
              <h2 className="flex items-center gap-2 text-lg font-bold text-navy">
                <CheckCircle2 className="h-5 w-5 text-teal" /> What this means
              </h2>
              <ul className="mt-4 space-y-3 text-sm text-ink-soft">
                <li>DuesPilot&rsquo;s operations team executes the day-to-day receivables workflow on your behalf, under rules and templates you&rsquo;ve approved.</li>
                <li>All external communication with your customers is conducted under agreed authorisation from your business.</li>
                <li>Your accounts team retains full visibility into every action taken, with nothing happening outside the platform.</li>
              </ul>
            </Card>
            <Card className="border-error/20 p-7">
              <h2 className="flex items-center gap-2 text-lg font-bold text-navy">
                <XCircle className="h-5 w-5 text-error" /> What&rsquo;s not included
              </h2>
              <ul className="mt-4 space-y-3 text-sm text-ink-soft">
                <li>DuesPilot does not hold, collect or process customer funds at any point.</li>
                <li>DuesPilot does not lend money, extend credit, or offer invoice financing.</li>
                <li>DuesPilot does not guarantee recovery of any outstanding amount.</li>
                <li>Your business remains fully responsible for commercial decisions, credit terms and payment acceptance.</li>
              </ul>
            </Card>
          </div>
        </Container>
      </Section>

      <Section className="bg-navy text-white">
        <Container className="flex flex-col items-center gap-5 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">
            Talk to us about adding managed support to your account
          </h2>
          <p className="max-w-xl text-white/70">
            We&rsquo;ll review your current receivables volume and process, and recommend whether the
            Growth or Business plan&rsquo;s managed-service scope fits best.
          </p>
          <Button href="/contact" size="lg">
            Discuss Managed Services <ArrowRight className="h-4 w-4" />
          </Button>
        </Container>
      </Section>
    </>
  );
}
