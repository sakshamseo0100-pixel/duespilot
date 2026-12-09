import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";
import { Container, Section, Eyebrow } from "@/components/ui/Container";
import { Card } from "@/components/ui/Card";
import { articles, categories } from "@/lib/resources-data";

export const metadata: Metadata = {
  title: "Resources",
  description:
    "Articles on MSME payment management, invoice management, accounts receivable, cash-flow management and payment follow-up strategies.",
};

export default function ResourcesPage() {
  return (
    <>
      <Section className="bg-gradient-to-b from-blue-light/60 to-transparent pb-10 pt-16">
        <Container className="max-w-3xl text-center">
          <Eyebrow>Resources</Eyebrow>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-navy sm:text-5xl">
            Receivables &amp; Business Finance Reading
          </h1>
          <p className="mt-5 text-lg text-ink-soft">
            Practical, India-specific guidance on managing receivables, reducing overdue payments and
            running a tighter accounts process.
          </p>
        </Container>
      </Section>

      <Section className="bg-white">
        <Container>
          <div className="flex flex-wrap justify-center gap-2">
            {categories.map((c) => (
              <span key={c} className="rounded-full border border-border bg-bg px-3.5 py-1.5 text-xs font-medium text-ink-soft">
                {c}
              </span>
            ))}
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {articles.map((a) => (
              <Card key={a.slug} className="flex flex-col p-6">
                <span className="w-fit rounded-full bg-blue-light px-2.5 py-1 text-[11px] font-semibold text-blue">
                  {a.category}
                </span>
                <h2 className="mt-3 text-lg font-bold text-navy">{a.title}</h2>
                <p className="mt-2 flex-1 text-sm text-ink-soft">{a.description}</p>
                <div className="mt-4 flex items-center justify-between">
                  <span className="flex items-center gap-1 text-xs text-ink-soft">
                    <Clock className="h-3.5 w-3.5" /> {a.readTime}
                  </span>
                  <Link href={`/resources/${a.slug}`} className="inline-flex items-center gap-1 text-sm font-semibold text-blue hover:underline">
                    Read <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Card>
            ))}
          </div>

          <p className="mt-10 text-center text-sm text-ink-soft">
            More articles across these categories are published regularly. Check back soon.
          </p>
        </Container>
      </Section>
    </>
  );
}
