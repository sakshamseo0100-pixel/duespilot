import type { Metadata } from "next";
import { Mail, Phone, MapPin } from "lucide-react";
import { Container, Section, Eyebrow } from "@/components/ui/Container";
import { Card } from "@/components/ui/Card";
import { DemoRequestForm } from "@/components/marketing/DemoRequestForm";

export const metadata: Metadata = {
  title: "Book a Free Demo",
  description:
    "Request a free demo of DuesPilot — tell us about your business and current receivables process, and our team will reach out to schedule a walkthrough.",
};

export default function ContactPage() {
  return (
    <Section className="pb-24 pt-14">
      <Container>
        <div className="grid gap-12 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <Eyebrow>Get a demo</Eyebrow>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
              Request Your Free Demo
            </h1>
            <p className="mt-4 text-ink-soft">
              Tell us a little about your business and current receivables process. Our team will
              reach out within one business day to schedule a walkthrough tailored to your invoice
              volume and workflow.
            </p>
            <div className="mt-8 space-y-4">
              <ContactRow icon={Mail} label="Email" value="hello@duespilot.in" />
              <ContactRow icon={Phone} label="Phone" value="+91 00000 00000 (placeholder)" />
              <ContactRow icon={MapPin} label="Based in" value="Ghaziabad &amp; Noida, Delhi NCR" html />
            </div>
            <Card className="mt-8 p-5">
              <p className="text-xs text-ink-soft">
                Submitted leads are validated here but not yet connected to a live CRM or database in
                this environment — see the deployment notes for what&rsquo;s required to connect a
                real backend.
              </p>
            </Card>
          </div>
          <div className="lg:col-span-3">
            <Card className="p-6 sm:p-8">
              <DemoRequestForm />
            </Card>
          </div>
        </div>
      </Container>
    </Section>
  );
}

function ContactRow({
  icon: Icon,
  label,
  value,
  html,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  html?: boolean;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-light text-blue">
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <p className="text-xs text-ink-soft">{label}</p>
        {html ? (
          <p className="text-sm font-medium text-ink" dangerouslySetInnerHTML={{ __html: value }} />
        ) : (
          <p className="text-sm font-medium text-ink">{value}</p>
        )}
      </div>
    </div>
  );
}
