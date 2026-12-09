import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Factory, Truck, Building2, Zap } from "lucide-react";
import { Container, Section, Eyebrow } from "@/components/ui/Container";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { solutions } from "@/lib/solutions-data";

export const metadata: Metadata = {
  title: "Solutions by Industry",
  description:
    "Receivables management solutions tailored for manufacturers, industrial distributors, wholesalers and industrial suppliers across Delhi NCR.",
};

const icons = [Factory, Truck, Building2, Zap];

export default function SolutionsPage() {
  return (
    <>
      <Section className="bg-gradient-to-b from-blue-light/60 to-transparent pb-10 pt-16">
        <Container className="max-w-3xl text-center">
          <Eyebrow>Solutions</Eyebrow>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-navy sm:text-5xl">
            Built Around How Your Industry Actually Gets Paid
          </h1>
          <p className="mt-5 text-lg text-ink-soft">
            The core platform is the same — but every industry has its own payment rhythm, dispute
            patterns and follow-up needs.
          </p>
        </Container>
      </Section>
      <Section className="bg-white">
        <Container>
          <div className="grid gap-6 sm:grid-cols-2">
            {solutions.map((s, idx) => {
              const Icon = icons[idx];
              return (
                <Card key={s.slug} className="p-7">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-light text-blue">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 text-xl font-bold text-navy">{s.industry}</h2>
                  <p className="mt-2 text-sm text-ink-soft">{s.intro}</p>
                  <Link
                    href={`/solutions/${s.slug}`}
                    className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-blue hover:underline"
                  >
                    See the {s.industry} solution <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Card>
              );
            })}
          </div>
        </Container>
      </Section>
      <Section className="bg-navy text-white">
        <Container className="flex flex-col items-center gap-5 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">Not seeing your exact industry?</h2>
          <p className="max-w-xl text-white/70">
            DuesPilot is built for any B2B business selling on credit terms. Talk to us about your
            specific receivables process.
          </p>
          <Button href="/contact" size="lg">
            Book a Free Demo <ArrowRight className="h-4 w-4" />
          </Button>
        </Container>
      </Section>
    </>
  );
}
