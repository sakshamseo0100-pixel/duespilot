import type { Metadata } from "next";
import { ArrowRight, Target, ShieldCheck, Users2, MapPin } from "lucide-react";
import { Container, Section, Eyebrow } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "About Us",
  description:
    "DuesPilot is a receivables management and operations platform built for Indian MSMEs — manufacturers, distributors and B2B wholesalers across Delhi NCR.",
};

export default function AboutPage() {
  return (
    <>
      <Section className="bg-gradient-to-b from-blue-light/60 to-transparent pb-10 pt-16">
        <Container className="max-w-3xl text-center">
          <Eyebrow>About DuesPilot</Eyebrow>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-navy sm:text-5xl">
            Built for the Way Indian MSMEs Actually Get Paid
          </h1>
          <p className="mt-5 text-lg text-ink-soft">
            DuesPilot started with a simple observation: Indian manufacturers, distributors and
            wholesalers routinely lose time and visibility chasing payments that are rightfully
            theirs — not because the money isn&rsquo;t there, but because the process isn&rsquo;t.
          </p>
        </Container>
      </Section>

      <Section className="bg-white">
        <Container>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Target, title: "Our focus", desc: "Receivables management and operations — not lending, not payments, not accounting." },
              { icon: ShieldCheck, title: "Our principle", desc: "Your business keeps every commercial decision. We organise the process; you stay in control." },
              { icon: Users2, title: "Our customers", desc: "MSME manufacturers, distributors, wholesalers and industrial suppliers across India." },
              { icon: MapPin, title: "Our base", desc: "Starting in Ghaziabad, Sahibabad, Noida, Greater Noida and the wider Delhi NCR region." },
            ].map((f) => (
              <Card key={f.title} className="p-6">
                <f.icon className="h-6 w-6 text-blue" />
                <h3 className="mt-3 font-semibold text-ink">{f.title}</h3>
                <p className="mt-2 text-sm text-ink-soft">{f.desc}</p>
              </Card>
            ))}
          </div>
        </Container>
      </Section>

      <Section>
        <Container className="max-w-3xl">
          <h2 className="text-2xl font-bold text-navy sm:text-3xl">What DuesPilot is — and isn&rsquo;t</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            <Card className="p-6">
              <h3 className="font-semibold text-teal">DuesPilot is</h3>
              <ul className="mt-3 space-y-2 text-sm text-ink-soft">
                <li>A receivables management software platform</li>
                <li>A managed receivables operations partner</li>
                <li>A tool that works alongside your existing accounting software</li>
              </ul>
            </Card>
            <Card className="p-6">
              <h3 className="font-semibold text-error">DuesPilot is not</h3>
              <ul className="mt-3 space-y-2 text-sm text-ink-soft">
                <li>A lending company or bank</li>
                <li>A payment gateway</li>
                <li>An accounting software replacement</li>
                <li>A debt collection agency or financing company</li>
              </ul>
            </Card>
          </div>
        </Container>
      </Section>

      <Section className="bg-navy text-white">
        <Container className="flex flex-col items-center gap-5 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">Want to see how we work?</h2>
          <Button href="/contact" size="lg">
            Book a Free Demo <ArrowRight className="h-4 w-4" />
          </Button>
        </Container>
      </Section>
    </>
  );
}
