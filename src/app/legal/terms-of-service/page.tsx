import type { Metadata } from "next";
import { Container, Section } from "@/components/ui/Container";
import { LegalDraftNotice } from "@/components/marketing/LegalDraftNotice";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <Section className="pb-20 pt-14">
      <Container className="max-w-3xl">
        <h1 className="text-3xl font-bold text-navy">Terms of Service (Draft)</h1>
        <p className="mt-2 text-sm text-ink-soft">Last updated: draft — not yet published</p>
        <div className="mt-6">
          <LegalDraftNotice />
        </div>
        <div className="space-y-6 text-sm leading-relaxed text-ink-soft">
          <section>
            <h2 className="text-lg font-semibold text-navy">1. The Service</h2>
            <p className="mt-2">
              DuesPilot provides a receivables management software platform and, where agreed,
              managed receivables operations services. DuesPilot is not a bank, lender, payment
              gateway, debt collection agency or financing company.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">2. Your Responsibilities</h2>
            <p className="mt-2">
              You are responsible for the accuracy of invoice, customer and payment data you upload,
              for all commercial decisions regarding your customers, and for ensuring that
              communications sent on your behalf are authorised.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">3. No Guarantee of Recovery</h2>
            <p className="mt-2">
              DuesPilot improves visibility and process discipline around receivables but does not
              guarantee that any outstanding amount will be recovered, or that a customer will pay by
              any particular date.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">4. Subscription &amp; Billing</h2>
            <p className="mt-2">
              Subscriptions are billed monthly (or as otherwise agreed) in advance. A one-time
              onboarding fee applies as communicated before your subscription begins. Prices are
              introductory and subject to revision with notice.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">5. Cancellation</h2>
            <p className="mt-2">
              You may cancel your subscription as per the notice period agreed during onboarding.
              Upon cancellation, you may export your data for a limited period before it is deleted
              per our Data Retention Policy.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">6. Managed Services Scope</h2>
            <p className="mt-2">
              Where managed receivables services are included, DuesPilot personnel act only within
              the scope and authorisation your business provides, and do not hold, collect or
              process customer funds at any point.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">7. Limitation of Liability</h2>
            <p className="mt-2">
              To the maximum extent permitted by law, DuesPilot&rsquo;s liability for any claim
              arising from the Service is limited to the fees paid for the Service in the preceding
              three months.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">8. Governing Law</h2>
            <p className="mt-2">These Terms are governed by the laws of India.</p>
          </section>
        </div>
      </Container>
    </Section>
  );
}
