import type { Metadata } from "next";
import { Container, Section } from "@/components/ui/Container";
import { LegalDraftNotice } from "@/components/marketing/LegalDraftNotice";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPolicyPage() {
  return (
    <Section className="pb-20 pt-14">
      <Container className="max-w-3xl">
        <h1 className="text-3xl font-bold text-navy">Privacy Policy (Draft)</h1>
        <p className="mt-2 text-sm text-ink-soft">Last updated: draft — not yet published</p>
        <div className="mt-6">
          <LegalDraftNotice />
        </div>
        <div className="space-y-6 text-sm leading-relaxed text-ink-soft">
          <section>
            <h2 className="text-lg font-semibold text-navy">1. Introduction</h2>
            <p className="mt-2">
              This Privacy Policy explains how DuesPilot (&ldquo;we&rdquo;, &ldquo;us&rdquo;)
              collects, uses, stores and protects information when you use our receivables
              management platform and related services (the &ldquo;Service&rdquo;).
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">2. Information We Collect</h2>
            <p className="mt-2">We collect information you provide directly, including:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Business and account information (company name, GSTIN, address)</li>
              <li>User account information (name, email, phone, role)</li>
              <li>Customer and invoice data you upload or enter (your customers&rsquo; names, contact details, invoice amounts and payment status)</li>
              <li>Communications sent through the platform (reminder content, follow-up notes)</li>
            </ul>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">3. How We Use Information</h2>
            <p className="mt-2">
              We use collected information to provide and improve the Service, including displaying
              your receivables data, sending reminders you configure, generating reports, and
              providing customer support. We do not sell your data or your customers&rsquo; data to
              third parties.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">4. Data Isolation &amp; Security</h2>
            <p className="mt-2">
              Each organisation&rsquo;s data is logically isolated from other organisations on the
              platform. We apply role-based access controls, encryption in transit (TLS) and at
              rest, and maintain audit logs of key account actions. No security system is
              infallible, and we encourage strong password practices and prompt reporting of any
              suspected unauthorised access.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">5. Third-Party Communication Channels</h2>
            <p className="mt-2">
              Where configured, reminders may be sent via email or the official WhatsApp Business
              Platform. These providers process message content solely to deliver your
              communications and are bound by their own data processing terms.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">6. Data Retention &amp; Deletion</h2>
            <p className="mt-2">
              We retain account and invoice data for as long as your account is active, and for a
              defined period after closure as described in our Data Retention Policy, to meet legal
              and accounting obligations. You may request deletion of your organisation&rsquo;s data
              subject to applicable law.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">7. Your Rights</h2>
            <p className="mt-2">
              Subject to applicable Indian data-protection law, you may request access to,
              correction of, or deletion of personal data we hold about you, by contacting
              privacy@duespilot.in.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">8. Changes to This Policy</h2>
            <p className="mt-2">
              We may update this policy from time to time. Material changes will be communicated to
              account administrators.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">9. Contact</h2>
            <p className="mt-2">Questions about this policy can be sent to privacy@duespilot.in.</p>
          </section>
        </div>
      </Container>
    </Section>
  );
}
