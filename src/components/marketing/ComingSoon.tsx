import { ArrowRight, ArrowLeft, Sparkles } from "lucide-react";
import { Container, Section } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";

export function ComingSoon({
  eyebrowLabel,
  heading,
  description,
}: {
  eyebrowLabel: string;
  heading: string;
  description: string;
}) {
  return (
    <Section className="bg-gradient-to-b from-blue-light/60 to-transparent py-24 sm:py-28">
      <Container className="flex max-w-2xl flex-col items-center text-center">
        <div className="relative flex h-28 w-28 items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-blue-light" />
          <div className="absolute inset-3 rounded-full border-2 border-dashed border-blue/30" />
          <Sparkles className="relative h-10 w-10 text-blue" />
        </div>

        <span className="mt-7 inline-flex items-center gap-1.5 rounded-full bg-navy px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wide text-white">
          Coming Soon
        </span>

        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-blue">{eyebrowLabel}</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-navy sm:text-4xl">{heading}</h1>
        <p className="mt-4 text-base text-ink-soft">{description}</p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <Button href="/" variant="outline" size="md">
            <ArrowLeft className="h-4 w-4" /> Back to Home
          </Button>
          <Button href="/contact" variant="primary" size="md">
            Book a Free Demo <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </Container>
    </Section>
  );
}
