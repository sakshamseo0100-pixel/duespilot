import Link from "next/link";
import {
  FileText,
  BellRing,
  RefreshCcw,
  BarChart3,
  ShieldAlert,
  Users,
  Factory,
  Truck,
  Package,
  Zap,
  Cog,
  Building2,
  CheckCircle2,
  ArrowRight,
  Upload,
  ListChecks,
  Send,
  MessageSquare,
  Wallet,
  FileBarChart,
} from "lucide-react";
import { Container, Section, Eyebrow } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DashboardMock } from "@/components/marketing/DashboardMock";
import { Faq } from "@/components/marketing/Faq";

export default function Home() {
  return (
    <>
      {/* Section 1: Hero */}
      <Section className="relative overflow-hidden pb-12 pt-14 sm:pt-20">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[32rem] bg-gradient-to-b from-blue-light/70 via-white to-transparent"
          aria-hidden
        />
        <Container>
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <Eyebrow>Built for B2B businesses managing recurring credit sales</Eyebrow>
              <h1 className="mt-5 text-4xl font-bold tracking-tight text-navy sm:text-5xl">
                Stop Chasing Payments. Start Managing Receivables.
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">
                DuesPilot helps Indian manufacturers, distributors and growing businesses track
                outstanding invoices, automate payment follow-ups, manage payment disputes and gain
                complete visibility into receivables.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button href="/contact" size="lg">
                  Book a Free Demo <ArrowRight className="h-4 w-4" />
                </Button>
                <Button href="/platform" variant="outline" size="lg">
                  Explore the Platform
                </Button>
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-soft">
                <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-teal" /> No lending, no debt collection</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-teal" /> Works alongside Tally &amp; Zoho Books</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-teal" /> Delhi NCR based support</span>
              </div>
            </div>
            <div className="animate-fade-up">
              <DashboardMock />
            </div>
          </div>
        </Container>
      </Section>

      {/* Section 2: The problem */}
      <Section className="bg-white">
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            <Eyebrow tone="teal">The problem</Eyebrow>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
              Your Business Has Earned the Revenue. So Why Is the Money Still Pending?
            </h2>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { title: "Too many unpaid invoices", desc: "Dozens of outstanding invoices across customers, with no single place to see what's due and when." },
              { title: "Manual payment follow-ups", desc: "Accounts staff spend hours every week calling and messaging customers for the same unpaid invoices." },
              { title: "Missed payment commitments", desc: "Customers promise to pay 'by Friday' — and there's no system tracking whether that promise was kept." },
              { title: "Unorganised Excel sheets", desc: "Receivables tracked across multiple spreadsheets that go out of date the moment someone makes a payment." },
              { title: "Poor visibility into overdue customers", desc: "No clear view of which customers are most overdue, or how long invoices have been outstanding." },
              { title: "Payment disputes", desc: "Quantity and rate disputes stall payment indefinitely with no documented trail of resolution." },
              { title: "Difficult reconciliation", desc: "Matching part-payments and advances against the right invoices becomes a manual, error-prone exercise." },
              { title: "Time-consuming management reports", desc: "Preparing an ageing report or outstanding summary for management takes a full day each month." },
            ].map((p) => (
              <Card key={p.title} className="p-5">
                <h3 className="font-semibold text-ink">{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{p.desc}</p>
              </Card>
            ))}
          </div>
        </Container>
      </Section>

      {/* Section 3: The solution */}
      <Section>
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            <Eyebrow>The DuesPilot solution</Eyebrow>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
              One Platform. Complete Receivables Control.
            </h2>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: FileText, title: "Invoice Management", desc: "Import or create invoices and track paid, unpaid and partially paid status in one place.", benefit: "No more scattered spreadsheets.", href: "/platform#invoice-management" },
              { icon: BellRing, title: "Payment Reminder Management", desc: "Schedule approved email and WhatsApp reminders for upcoming and overdue payments.", benefit: "Consistent follow-up, without the manual effort.", href: "/platform#reminders" },
              { icon: RefreshCcw, title: "Payment Reconciliation", desc: "Record full and partial payments and automatically calculate the remaining outstanding balance.", benefit: "Always know the true outstanding amount.", href: "/platform#reconciliation" },
              { icon: BarChart3, title: "Receivables Analytics", desc: "Ageing reports, customer-wise outstanding and collection trends, ready whenever you need them.", benefit: "Management reports in minutes, not days.", href: "/platform#analytics" },
              { icon: ShieldAlert, title: "Dispute Management", desc: "Log disputes with category, documentation and resolution notes so nothing falls through the cracks.", benefit: "A clear audit trail on every disputed invoice.", href: "/platform#disputes" },
              { icon: Users, title: "Managed Receivables Operations", desc: "An extended team that helps organise invoices, plan follow-ups and prepare weekly reports.", benefit: "Operational support without hiring more staff.", href: "/managed-services" },
            ].map((f) => (
              <Card key={f.title} className="flex flex-col p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-light text-blue">
                  <f.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-semibold text-ink">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{f.desc}</p>
                <p className="mt-3 text-sm font-medium text-teal">{f.benefit}</p>
                <Link href={f.href} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-blue hover:underline">
                  Learn more <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Card>
            ))}
          </div>
        </Container>
      </Section>

      {/* Section 4: How it works */}
      <Section className="bg-white">
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            <Eyebrow tone="teal">How DuesPilot works</Eyebrow>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
              From Invoice Upload to Management Report
            </h2>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Upload, title: "Upload invoice data", desc: "Import from Excel/CSV or your existing accounting software." },
              { icon: ListChecks, title: "Organise invoices", desc: "Invoices are structured by customer, due date and status." },
              { icon: BellRing, title: "Identify payments", desc: "Upcoming and overdue payments are automatically flagged." },
              { icon: Send, title: "Schedule reminders", desc: "Approved reminders go out on your preferred schedule." },
              { icon: MessageSquare, title: "Track responses", desc: "Customer replies and promise-to-pay dates are logged." },
              { icon: Wallet, title: "Record payments", desc: "Full and partial payments are recorded against invoices." },
              { icon: RefreshCcw, title: "Reconcile balances", desc: "Outstanding balances update automatically after each entry." },
              { icon: FileBarChart, title: "Generate reports", desc: "Ageing and outstanding reports are ready on demand." },
            ].map((s, idx) => (
              <div key={s.title} className="relative rounded-2xl border border-border bg-bg/40 p-5">
                <span className="absolute -top-3 left-5 flex h-6 w-6 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">
                  {idx + 1}
                </span>
                <s.icon className="mt-2 h-5 w-5 text-blue" />
                <h3 className="mt-3 text-sm font-semibold text-ink">{s.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">{s.desc}</p>
              </div>
            ))}
          </div>
        </Container>
      </Section>

      {/* Section 5: Dashboard preview */}
      <Section>
        <Container>
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <Eyebrow>Product preview</Eyebrow>
              <h2 className="mt-4 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
                See Your Receivables the Way Your Finance Team Should
              </h2>
              <p className="mt-4 text-ink-soft">
                A single dashboard for total outstanding, overdue amounts, invoice ageing, top overdue
                customers and recent follow-up activity — updated as invoices and payments are recorded.
              </p>
              <Button href="/dashboard" variant="outline" className="mt-6">
                Explore the interactive demo dashboard <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
            <DashboardMock />
          </div>
        </Container>
      </Section>

      {/* Section 6: Benefits */}
      <Section className="bg-navy text-white">
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            <Eyebrow tone="teal">Benefits</Eyebrow>
            <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
              More Control for Your Finance Team. Less Manual Work.
            </h2>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              "Centralised invoice visibility",
              "Structured follow-up processes",
              "Better payment tracking",
              "Organised customer communication",
              "Reduced manual reporting effort",
              "Improved receivables visibility",
              "Better operational accountability",
              "A single source of truth for outstanding dues",
            ].map((b) => (
              <div key={b} className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/5 p-4">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
                <span className="text-sm text-white/90">{b}</span>
              </div>
            ))}
          </div>
          <p className="mx-auto mt-8 max-w-2xl text-center text-xs text-white/50">
            DuesPilot improves visibility and process discipline around receivables. It does not
            guarantee payment recovery or a specific improvement in cash flow.
          </p>
        </Container>
      </Section>

      {/* Section 7: Who we serve */}
      <Section className="bg-white">
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            <Eyebrow>Who we serve</Eyebrow>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
              Built for Industrial &amp; B2B Businesses Across Delhi NCR
            </h2>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: Factory, title: "Manufacturers", desc: "Track receivables from dealers and distributors buying on credit terms." },
              { icon: Truck, title: "Industrial Distributors", desc: "Manage outstanding balances across a large, recurring customer base." },
              { icon: Building2, title: "Wholesale Businesses", desc: "Stay on top of high-volume, high-frequency invoice cycles." },
              { icon: Package, title: "Packaging Companies", desc: "Follow up on recurring orders with consistent, documented reminders." },
              { icon: Zap, title: "Electrical Suppliers", desc: "Handle long payment cycles with structured ageing visibility." },
              { icon: Cog, title: "Auto Component Suppliers", desc: "Manage receivables across OEM and aftermarket customer segments." },
            ].map((s) => (
              <Card key={s.title} className="flex items-start gap-4 p-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-light text-teal">
                  <s.icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-ink">{s.title}</h3>
                  <p className="mt-1 text-sm text-ink-soft">{s.desc}</p>
                </div>
              </Card>
            ))}
          </div>
        </Container>
      </Section>

      {/* Section 8: SaaS + Managed services */}
      <Section>
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            <Eyebrow tone="teal">Two ways to work with DuesPilot</Eyebrow>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
              Software Platform or Managed Operations — Your Choice
            </h2>
          </div>
          <div className="mt-12 grid gap-6 lg:grid-cols-2">
            <Card className="p-7">
              <h3 className="text-xl font-bold text-navy">Software Platform</h3>
              <p className="mt-2 text-sm text-ink-soft">
                For businesses that want to manage receivables internally using DuesPilot software.
                Your own accounts team gets full access to invoices, reminders, reconciliation and
                reporting tools.
              </p>
              <Button href="/platform" variant="outline" className="mt-5">
                See platform features
              </Button>
            </Card>
            <Card className="p-7">
              <h3 className="text-xl font-bold text-navy">Managed Receivables Services</h3>
              <p className="mt-2 text-sm text-ink-soft">
                For businesses that want additional operational assistance — invoice data
                organisation, follow-up planning, approved reminders, dispute documentation, and
                weekly &amp; monthly reports. DuesPilot works alongside your existing accounts team.
              </p>
              <Button href="/managed-services" variant="outline" className="mt-5">
                Explore managed services
              </Button>
            </Card>
          </div>
        </Container>
      </Section>

      {/* Section 9: Pricing preview */}
      <Section className="bg-white">
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            <Eyebrow>Pricing</Eyebrow>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
              Simple, Proposed Introductory Pricing
            </h2>
            <p className="mt-3 text-ink-soft">
              Final scope and pricing are confirmed during onboarding based on invoice volume and
              service needs.
            </p>
          </div>
          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {[
              { name: "Starter", price: "₹3,999", desc: "For small businesses getting started with organised receivables.", features: ["Up to 150 active invoices", "Core dashboard &amp; analytics", "Email reminders", "Manual reconciliation", "Standard support"] },
              { name: "Growth", price: "₹7,999", desc: "For growing businesses with a larger, recurring customer base.", features: ["Up to 500 active invoices", "Email + WhatsApp-ready reminders", "Advanced ageing &amp; reports", "Dispute management", "Priority support"], highlighted: true },
              { name: "Business", price: "₹14,999", desc: "For established businesses needing managed support.", features: ["Unlimited active invoices", "All Growth features", "Monthly managed-service review", "Custom reporting", "Dedicated account support"] },
            ].map((p) => (
              <Card key={p.name} className={`relative p-7 ${p.highlighted ? "border-blue ring-2 ring-blue/20" : ""}`}>
                {p.highlighted && (
                  <span className="absolute -top-3 left-7 rounded-full bg-blue px-3 py-1 text-xs font-semibold text-white">
                    Most popular
                  </span>
                )}
                <h3 className="text-lg font-bold text-navy">{p.name}</h3>
                <p className="mt-3 text-3xl font-bold text-ink">
                  {p.price}
                  <span className="text-sm font-medium text-ink-soft">/month</span>
                </p>
                <p className="mt-2 text-sm text-ink-soft">{p.desc}</p>
                <ul className="mt-5 space-y-2.5">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-ink">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button href="/pricing" variant={p.highlighted ? "primary" : "outline"} className="mt-6 w-full">
                  Find the Right Plan
                </Button>
              </Card>
            ))}
          </div>
          <p className="mt-6 text-center text-xs text-ink-soft">
            One-time onboarding fee of ₹5,000–₹15,000 applies depending on requirements. Prices are
            proposed introductory rates and may be adjusted.
          </p>
        </Container>
      </Section>

      {/* Section 10: FAQ */}
      <Section>
        <Container className="max-w-3xl">
          <div className="text-center">
            <Eyebrow tone="teal">FAQ</Eyebrow>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
              Frequently Asked Questions
            </h2>
          </div>
          <div className="mt-10">
            <Faq
              items={[
                { q: "What is DuesPilot?", a: "DuesPilot is a receivables management and operations platform that helps B2B businesses track outstanding invoices, follow up on payments, manage disputes and get clear reporting on their receivables." },
                { q: "Who can use DuesPilot?", a: "DuesPilot is built for Indian manufacturers, industrial distributors, wholesalers and other B2B businesses that sell on credit terms, particularly in and around Delhi NCR." },
                { q: "Is DuesPilot an accounting software?", a: "No. DuesPilot is not a replacement for your accounting software. It focuses specifically on receivables tracking, follow-ups and reporting, and is designed to work alongside tools like Tally or Zoho Books." },
                { q: "Can I upload Excel invoice data?", a: "Yes. You can import invoice and customer data from Excel or CSV files during onboarding and on an ongoing basis." },
                { q: "Does DuesPilot send automatic reminders?", a: "DuesPilot schedules reminders based on rules and templates you approve. Reminders are sent through configured email, and WhatsApp once official Business Platform integration is enabled for your account." },
                { q: "Can I customise payment reminders?", a: "Yes, reminder templates, tone and scheduling can be customised per customer or customer segment." },
                { q: "Does DuesPilot handle payment reconciliation?", a: "You can record full and partial payments against invoices, and DuesPilot calculates the remaining outstanding balance. It does not automatically access or match live bank transactions unless a specific authorised integration is configured." },
                { q: "Does DuesPilot collect money?", a: "No. DuesPilot does not collect, hold or process customer payments. Payments continue to be made directly to your business through your existing payment channels." },
                { q: "Does DuesPilot provide loans?", a: "No. DuesPilot is not a lender, bank or financing company, and does not provide loans, credit lines or invoice discounting." },
                { q: "Can my accounts team use the platform?", a: "Yes. DuesPilot supports multiple users with role-based access so your accounts and finance team can work within the platform directly." },
                { q: "Is my financial information secure?", a: "DuesPilot uses role-based access controls, organisation-level data isolation and encryption in transit and at rest. See our Privacy Policy for more detail." },
                { q: "Can I use DuesPilot with Tally or Zoho Books?", a: "DuesPilot is designed with future integration with TallyPrime and Zoho Books in mind. Until a live, tested integration is available for your account, invoice data can be imported via Excel/CSV export from these tools." },
                { q: "What happens if a customer disputes an invoice?", a: "You can log the dispute with category, description and supporting documentation. The dispute is tracked through to resolution with assigned ownership and next-action dates." },
                { q: "Can I cancel my subscription?", a: "Yes, subscriptions are billed monthly and can be cancelled as per the terms agreed during onboarding." },
              ]}
            />
          </div>
        </Container>
      </Section>

      {/* Section 11: Final CTA */}
      <Section className="bg-gradient-to-br from-navy to-navy-dark text-white">
        <Container className="text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Take Control of Your Outstanding Payments.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-white/70">
            Let&rsquo;s understand your current receivables process and show you how DuesPilot can
            organise it.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button href="/contact" size="lg">
              Book Your Free Demo <ArrowRight className="h-4 w-4" />
            </Button>
            <Button href="/pricing" variant="outline" size="lg" className="border-white/30 bg-transparent text-white hover:bg-white/10">
              View Pricing
            </Button>
          </div>
        </Container>
      </Section>
    </>
  );
}
