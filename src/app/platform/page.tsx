import type { Metadata } from "next";
import {
  FileText,
  BellRing,
  RefreshCcw,
  BarChart3,
  ShieldAlert,
  Users,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { Container, Section, Eyebrow } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Platform — Invoice, Reminders, Reconciliation & Analytics",
  description:
    "Explore DuesPilot's receivables modules: invoice management, payment reminders, reconciliation, analytics, dispute management and customer management.",
};

const modules = [
  {
    id: "invoice-management",
    icon: FileText,
    title: "Invoice Management",
    tagline: "A single, organised record of every invoice you've raised.",
    features: [
      "Excel/CSV invoice imports",
      "Invoice creation or registration",
      "Customer information linked to every invoice",
      "Invoice numbers, dates and due dates",
      "Total amounts with paid, unpaid and partially paid statuses",
      "Search and filters across customer, status and date range",
      "Complete invoice history per customer",
    ],
  },
  {
    id: "reminders",
    icon: BellRing,
    title: "Payment Reminder Management",
    tagline: "Structured, approved reminders instead of ad-hoc calls.",
    features: [
      "Upcoming payment reminders ahead of due dates",
      "Overdue reminders with escalating urgency",
      "Custom reminder templates by customer or segment",
      "Email reminders, ready to configure today",
      "Official WhatsApp Business Platform integration readiness",
      "Reminder scheduling by day, customer or invoice group",
      "Full reminder logs for every communication sent",
      "Customer communication preference tracking",
    ],
  },
  {
    id: "reconciliation",
    icon: RefreshCcw,
    title: "Payment Reconciliation",
    tagline: "Know exactly what's still outstanding, invoice by invoice.",
    features: [
      "Record received payments against specific invoices",
      "Partial payment support with automatic balance updates",
      "Invoice-to-payment matching",
      "Outstanding balance calculation in real time",
      "Manual verification workflow for accounts teams",
      "Payment reference numbers for audit trail",
      "Full reconciliation history",
    ],
    note:
      "DuesPilot does not automatically access or match live bank transactions. Payments are recorded by your team, or confirmed through an authorised integration where one has been implemented.",
  },
  {
    id: "analytics",
    icon: BarChart3,
    title: "Receivables Analytics",
    tagline: "Management reporting without the manual spreadsheet work.",
    features: [
      "Total outstanding and overdue amount, always current",
      "Due-this-week and recently paid summaries",
      "Customer-wise outstanding balances",
      "Invoice ageing across configurable buckets",
      "Collection trends across recent months",
      "Monthly performance summaries",
      "Exportable reports for management review",
    ],
  },
  {
    id: "disputes",
    icon: ShieldAlert,
    title: "Dispute Management",
    tagline: "A documented trail for every disputed invoice.",
    features: [
      "Dispute category (quantity, quality, rate, billing, damage, delivery)",
      "Detailed dispute description",
      "Related invoice reference",
      "Assigned employee ownership",
      "Current status tracking through to resolution",
      "Supporting documentation attachments",
      "Resolution notes and next-action dates",
    ],
  },
  {
    id: "customers",
    icon: Users,
    title: "Customer Management",
    tagline: "Every customer's full receivables relationship in one profile.",
    features: [
      "Customer profile with company and contact details",
      "Outstanding balance and overdue amount at a glance",
      "Complete invoice history",
      "Complete payment history",
      "Follow-up history across all channels",
      "Payment terms configured per customer",
      "Internal notes for the accounts team",
    ],
  },
];

export default function PlatformPage() {
  return (
    <>
      <Section className="bg-gradient-to-b from-blue-light/60 to-transparent pb-10 pt-16">
        <Container className="max-w-3xl text-center">
          <Eyebrow>The Platform</Eyebrow>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-navy sm:text-5xl">
            Every Receivables Module Your Finance Team Needs
          </h1>
          <p className="mt-5 text-lg text-ink-soft">
            Six connected modules — invoice management, reminders, reconciliation, analytics,
            disputes and customer management — working from one shared source of truth.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button href="/contact" size="lg">
              Book a Free Demo <ArrowRight className="h-4 w-4" />
            </Button>
            <Button href="/dashboard" variant="outline" size="lg">
              View Interactive Demo
            </Button>
          </div>
        </Container>
      </Section>

      {modules.map((m, idx) => (
        <Section key={m.id} id={m.id} className={idx % 2 === 1 ? "bg-white" : undefined}>
          <Container>
            <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
              <div className={idx % 2 === 1 ? "lg:order-2" : undefined}>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-light text-blue">
                  <m.icon className="h-6 w-6" />
                </div>
                <h2 className="mt-5 text-2xl font-bold text-navy sm:text-3xl">{m.title}</h2>
                <p className="mt-2 text-ink-soft">{m.tagline}</p>
                {m.note && (
                  <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-warning">
                    {m.note}
                  </p>
                )}
              </div>
              <Card className={`p-6 ${idx % 2 === 1 ? "lg:order-1" : ""}`}>
                <ul className="space-y-3">
                  {m.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-sm text-ink">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
                      {f}
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </Container>
        </Section>
      ))}

      <Section className="bg-navy text-white">
        <Container className="flex flex-col items-center gap-5 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">See every module working together</h2>
          <p className="max-w-xl text-white/70">
            Walk through the live demo dashboard, or book a short call with our team to see the
            platform mapped to your own receivables process.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button href="/dashboard" size="lg">
              Explore the Demo Dashboard
            </Button>
            <Button href="/contact" variant="outline" size="lg" className="border-white/30 bg-transparent text-white hover:bg-white/10">
              Book a Free Demo
            </Button>
          </div>
        </Container>
      </Section>
    </>
  );
}
