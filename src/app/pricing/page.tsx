import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { Container, Section, Eyebrow } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { PricingTable } from "@/components/marketing/PricingTable";
import { Faq } from "@/components/marketing/Faq";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "DuesPilot pricing — Free, Starter, Growth and Custom plans for receivables management. Start free, no card required.",
};

export default function PricingPage() {
  return (
    <>
      <Section className="bg-gradient-to-b from-blue-light/60 to-transparent pb-10 pt-16">
        <Container className="max-w-3xl text-center">
          <Eyebrow>Pricing</Eyebrow>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-navy sm:text-5xl">
            Simple Plans That Grow With You
          </h1>
          <p className="mt-5 text-lg text-ink-soft">
            Start free — no card required. Upgrade whenever your customer or invoice volume outgrows
            your current plan.
          </p>
        </Container>
      </Section>

      <Section className="bg-white">
        <Container>
          <PricingTable />
        </Container>
      </Section>

      <Section className="bg-white">
        <Container className="max-w-3xl">
          <h2 className="text-center text-2xl font-bold text-navy sm:text-3xl">Pricing FAQ</h2>
          <div className="mt-8">
            <Faq
              items={[
                { q: "What counts as an 'active invoice'?", a: "An active invoice is any invoice that is unpaid, partially paid, overdue or disputed. Paid and cancelled invoices never count toward your plan's limit." },
                { q: "What happens if I reach my plan's limit?", a: "You'll see a clear message and an upgrade option before you can add another customer or invoice beyond your plan's limit — nothing is blocked silently, and nothing you've already added is ever touched." },
                { q: "What happens to my data if I downgrade?", a: "Nothing is ever deleted. All your existing customers, invoices, payments and history stay exactly as they are. If your usage is above the new plan's limit, you simply can't add more until you're back within it or upgrade again." },
                { q: "Can I change plans later?", a: "Yes. Downgrading to Free, Starter or Growth is instant from your dashboard's Plan & Billing page. Moving to a higher plan currently goes through our team rather than automatic self-serve checkout." },
                { q: "I have more than 100 customers — what do I pay?", a: "Custom starts at ₹4,999/month and covers up to 300 customers and 300 active invoices, with full AI and every platform feature. Above 300 we quote on the same rate card rather than inventing a number — tell us your customer count and we'll give you the figure on the first call, not after a discovery process." },
                { q: "Is AI access available on every plan?", a: "Free has no AI access. Starter includes a limited monthly AI question allowance. Growth includes full AI insights under a generous fair-use allowance. Custom plans get a configured allowance." },
                { q: "What support do I get?", a: "Every plan, including Free, gets standard support. Custom plans can arrange a dedicated support setup." },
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
