import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2, XCircle } from "lucide-react";
import { Container, Section, Eyebrow } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { solutions } from "@/lib/solutions-data";

export function generateStaticParams() {
  return solutions.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const s = solutions.find((s) => s.slug === slug);
  if (!s) return {};
  return {
    title: s.heading,
    description: s.intro,
  };
}

export default async function SolutionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = solutions.find((s) => s.slug === slug);
  if (!s) notFound();

  return (
    <>
      <Section className="bg-gradient-to-b from-blue-light/60 to-transparent pb-10 pt-16">
        <Container className="max-w-3xl text-center">
          <Eyebrow>{s.industry}</Eyebrow>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-navy sm:text-5xl">{s.heading}</h1>
          <p className="mt-5 text-lg text-ink-soft">{s.intro}</p>
          <Button href="/contact" size="lg" className="mt-8">
            Book a Free Demo <ArrowRight className="h-4 w-4" />
          </Button>
        </Container>
      </Section>

      <Section className="bg-white">
        <Container>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-7">
              <h2 className="flex items-center gap-2 text-lg font-bold text-navy">
                <XCircle className="h-5 w-5 text-error" /> Common challenges
              </h2>
              <ul className="mt-4 space-y-2.5">
                {s.challenges.map((c) => (
                  <li key={c} className="text-sm text-ink-soft">
                    • {c}
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="border-teal/30 p-7">
              <h2 className="flex items-center gap-2 text-lg font-bold text-navy">
                <CheckCircle2 className="h-5 w-5 text-teal" /> How DuesPilot helps
              </h2>
              <ul className="mt-4 space-y-2.5">
                {s.howDuesPilotHelps.map((c) => (
                  <li key={c} className="text-sm text-ink-soft">
                    • {c}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </Container>
      </Section>

      <Section>
        <Container>
          <h2 className="text-center text-2xl font-bold text-navy sm:text-3xl">Example workflow</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {s.workflow.map((w, idx) => (
              <div key={w.step} className="relative rounded-2xl border border-border bg-white p-5">
                <span className="absolute -top-3 left-5 flex h-6 w-6 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">
                  {idx + 1}
                </span>
                <h3 className="mt-2 text-sm font-semibold text-ink">{w.step}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">{w.detail}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap justify-center gap-2">
            {s.features.map((f) => (
              <span key={f} className="rounded-full border border-border bg-white px-3 py-1 text-xs font-medium text-ink-soft">
                {f}
              </span>
            ))}
          </div>
        </Container>
      </Section>

      <Section className="bg-navy text-white">
        <Container className="flex flex-col items-center gap-5 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">
            See DuesPilot mapped to your {s.industry.toLowerCase()} business
          </h2>
          <Button href="/contact" size="lg">
            Book a Free Demo <ArrowRight className="h-4 w-4" />
          </Button>
        </Container>
      </Section>
    </>
  );
}
