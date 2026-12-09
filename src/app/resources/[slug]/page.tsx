import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock } from "lucide-react";
import { Container, Section } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { articles } from "@/lib/resources-data";

export function generateStaticParams() {
  return articles.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const a = articles.find((a) => a.slug === slug);
  if (!a) return {};
  return { title: a.title, description: a.description };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = articles.find((a) => a.slug === slug);
  if (!a) notFound();

  return (
    <Section className="pb-20 pt-14">
      <Container className="max-w-2xl">
        <Link href="/resources" className="inline-flex items-center gap-1 text-sm font-medium text-blue hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Resources
        </Link>
        <span className="mt-6 block w-fit rounded-full bg-blue-light px-2.5 py-1 text-[11px] font-semibold text-blue">
          {a.category}
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-navy sm:text-4xl">{a.title}</h1>
        <span className="mt-3 flex items-center gap-1 text-xs text-ink-soft">
          <Clock className="h-3.5 w-3.5" /> {a.readTime}
        </span>
        <div className="prose-sm mt-8 space-y-5 text-[15px] leading-relaxed text-ink-soft">
          {a.body.map((p, idx) => (
            <p key={idx}>{p}</p>
          ))}
        </div>
        <div className="mt-12 rounded-2xl border border-border bg-bg/60 p-6 text-center">
          <p className="font-semibold text-navy">See this in practice</p>
          <p className="mt-1 text-sm text-ink-soft">Explore how DuesPilot puts these ideas into a working dashboard.</p>
          <Button href="/dashboard" variant="outline" className="mt-4">
            View the Demo Dashboard <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </Container>
    </Section>
  );
}
