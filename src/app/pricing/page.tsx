import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { Container, Section, Eyebrow } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { PricingTable } from "@/components/marketing/PricingTable";
import { Faq } from "@/components/marketing/Faq";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "DuesPilot pricing — Starter, Growth and Business plans for receivables management, plus managed services and one-time onboarding.",
};

export default function PricingPage() {
  return (
    <>
      <Section className="bg-gradient-to-b from-blue-light/60 to-transparent pb-10 pt-16">
        <Container className="max-w-3xl text-center">
          <Eyebrow>Pricing</Eyebrow>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-navy sm:text-5xl">
            Proposed Introductory Pricing
          </h1>
          <p className="mt-5 text-lg text-ink-soft">
            These are proposed introductory plans. Final scope — invoice volume, number of users and
            managed-service involvement — is confirmed together during onboarding.
          </p>
        </Container>
      </Section>

      <Section className="bg-white">
        <Container>
          <PricingTable />
        </Container>
      </Section>

      <Section>
        <Container className="max-w-3xl">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-warning">
            <h2 className="font-semibold text-navy">One-time onboarding fee</h2>
            <p className="mt-2 text-ink-soft">
              A one-time onboarding and implementation fee of <strong>₹5,000–₹15,000</strong> applies,
              depending on the complexity of your invoice history, number of customers and the
              integrations required. This is confirmed before onboarding begins.
            </p>
          </div>
        </Container>
      </Section>

      <Section className="bg-white">
        <Container className="max-w-3xl">
          <h2 className="text-center text-2xl font-bold text-navy sm:text-3xl">Pricing FAQ</h2>
          <div className="mt-8">
            <Faq
              items={[
                { q: "What counts as an 'active invoice'?", a: "An active invoice is any invoice that is unpaid, partially paid, overdue or disputed. Paid and cancelled invoices do not count toward your plan's limit." },
                { q: "What happens if I go over my invoice limit?", a: "We&rsquo;ll reach out before any limit is reached to discuss upgrading to the next plan — invoices are never blocked without notice." },
                { q: "Is the managed service included in every plan?", a: "Managed services are available as an add-on with the Growth plan and included in a scoped form with the Business plan. Starter is software-only." },
                { q: "Can I change plans later?", a: "Yes, you can upgrade or downgrade as your invoice volume and requirements change, subject to the terms agreed during onboarding." },
                { q: "Are these final prices?", a: "These are proposed introductory prices for early customers. Final pricing and scope are confirmed together before your subscription begins." },
              ]}
            />
          </div>
        </Container>
      </Section>

      <Section className="bg-navy text-white">
        <Container className="flex flex-col items-center gap-5 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">Find the Right Plan</h2>
          <p className="max-w-xl text-white/70">
            Tell us about your invoice volume and current process, and we&rsquo;ll recommend the right
            starting point.
          </p>
          <Button href="/contact" size="lg">
            Book a Free Demo <ArrowRight className="h-4 w-4" />
          </Button>
        </Container>
      </Section>
    </>
  );
}
