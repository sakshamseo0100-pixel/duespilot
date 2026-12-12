import type { Metadata } from "next";
import Link from "next/link";
import { Container, Section } from "@/components/ui/Container";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The terms that govern your use of DuesPilot's receivables management platform.",
};

const LAST_UPDATED = "12 December 2026";

function Sec({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold text-navy">
        {n}. {title}
      </h2>
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  );
}

export default function TermsPage() {
  return (
    <Section className="pb-20 pt-14">
      <Container className="max-w-3xl">
        <h1 className="text-3xl font-bold text-navy">Terms of Service</h1>
        <p className="mt-2 text-sm text-ink-soft">Last updated: {LAST_UPDATED}</p>
        <p className="mt-6 text-sm leading-relaxed text-ink-soft">
          These Terms of Service (&ldquo;Terms&rdquo;) are an agreement between you (the business signing up,
          and each person using the account on its behalf) and DuesPilot (&ldquo;DuesPilot&rdquo;,
          &ldquo;we&rdquo;, &ldquo;us&rdquo;). By creating an account or using the Service you agree to these
          Terms and to our <Link href="/legal/privacy-policy" className="text-blue hover:underline">Privacy Policy</Link>.
          If you are accepting on behalf of a company, you confirm you have the authority to do so.
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-ink-soft">
          <Sec n={1} title="The Service">
            <p>
              DuesPilot is a receivables management platform: it helps businesses track invoices and payments,
              organise collection follow-ups, send payment reminders, manage disputes and understand customer
              risk. Where separately agreed, we also provide managed receivables operations services.
            </p>
            <p>
              DuesPilot is <strong>not</strong> a bank, lender, payment gateway, credit bureau, debt collection
              agency or financing company. We never hold, collect or process your customers&rsquo; funds. Any
              payment your customer reports through their statement page is a notification to you, not a
              transaction.
            </p>
          </Sec>

          <Sec n={2} title="Accounts and access">
            <p>
              You must provide accurate signup details and keep your login credentials confidential. You are
              responsible for everything done under your account, including by teammates you invite. Each
              teammate must be a real person; accounts may not be shared. Tell us promptly at the address in
              section 13 if you believe an account has been compromised.
            </p>
            <p>
              You may sign in with a password or with Google. If you use Google sign-in, Google&rsquo;s terms
              also apply to that sign-in.
            </p>
          </Sec>

          <Sec n={3} title="Your data and your responsibilities">
            <p>
              You own the invoice, customer, payment and communication data you upload or create (&ldquo;Your
              Data&rdquo;). You are responsible for its accuracy, for having the right to use it, and for all
              commercial decisions about your customers. You must ensure that reminders, statements and other
              communications sent through the Service to your customers are authorised and lawful, and that you
              have an appropriate basis to share your customers&rsquo; contact details with us.
            </p>
            <p>
              You grant us a limited licence to host, process and transmit Your Data solely to provide the
              Service to you, including to send communications you configure and to generate the reports,
              scores and AI summaries shown in your account.
            </p>
          </Sec>

          <Sec n={4} title="Acceptable use">
            <p>You must not use the Service to:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>send unlawful, harassing, misleading or threatening communications, or communications that breach applicable debt-collection or consumer-protection rules;</li>
              <li>upload data you do not have the right to use, or personal data of individuals without a lawful basis;</li>
              <li>probe, scrape, overload or interfere with the Service, or attempt to access other customers&rsquo; data;</li>
              <li>resell or white-label the Service without our written agreement.</li>
            </ul>
            <p>We may suspend an account that breaches this section after giving reasonable notice where practical.</p>
          </Sec>

          <Sec n={5} title="No guarantee of recovery">
            <p>
              The Service improves visibility and discipline around receivables. It does not guarantee that any
              amount will be recovered, that any customer will pay by a given date, or that a risk score or AI
              suggestion is correct. Risk scores, insights and the AI assistant are decision support; you remain
              responsible for every action taken on them.
            </p>
          </Sec>

          <Sec n={6} title="Plans, billing and changes">
            <p>
              Paid plans are billed in advance for the period shown at the time of purchase. Plan limits (such as
              the number of customers or active invoices) are described on the pricing page and in your Billing
              settings; if you exceed them we will prompt you to upgrade rather than delete data. A one-time
              onboarding fee applies where communicated before your subscription begins. Prices may change with
              at least 30 days&rsquo; notice; changes do not affect a period you have already paid for. Taxes are
              added where applicable.
            </p>
          </Sec>

          <Sec n={7} title="Cancellation and data export">
            <p>
              You may cancel at any time from your Billing settings or by contacting us; access continues until
              the end of the paid period. After cancellation you can export Your Data for 30 days, after which we
              delete it from our active systems (backups are purged on their normal cycle, no later than 90
              days). We may close free or inactive accounts after 12 months of inactivity, with notice to the
              account email.
            </p>
          </Sec>

          <Sec n={8} title="Managed services">
            <p>
              Where managed receivables services are included in your plan, DuesPilot personnel act only within
              the scope and authority your business gives in writing, communicate with your customers in your
              name, and never hold, collect or process funds. You remain the principal in every customer
              relationship.
            </p>
          </Sec>

          <Sec n={9} title="Third-party services">
            <p>
              The Service relies on third-party providers for hosting, databases, email delivery, sign-in and AI
              processing. We choose providers with appropriate security practices and list the current ones in
              our Privacy Policy. Their availability is outside our direct control, and features that depend on
              them (for example email delivery) may be temporarily unavailable.
            </p>
          </Sec>

          <Sec n={10} title="Intellectual property">
            <p>
              The Service, its software, design and content (other than Your Data) belong to DuesPilot and its
              licensors. You may not copy, modify, reverse-engineer or create derivative works of the Service
              except as permitted by law. Feedback you give us may be used to improve the Service without
              obligation to you.
            </p>
          </Sec>

          <Sec n={11} title="Availability, warranties and liability">
            <p>
              We aim for high availability but the Service is provided &ldquo;as is&rdquo; and &ldquo;as
              available&rdquo;. To the maximum extent permitted by law we exclude all implied warranties, and our
              total liability for any claim arising from or relating to the Service is limited to the fees you
              paid for the Service in the three months before the claim arose. We are not liable for indirect,
              consequential or special losses, loss of profit, or losses arising from Your Data being inaccurate
              or from decisions you take on information in the Service. Nothing in these Terms limits liability
              that cannot be limited by law.
            </p>
          </Sec>

          <Sec n={12} title="Changes to the Service or these Terms">
            <p>
              We may improve or change features over time. If we make a material change to these Terms we will
              notify the account email or show a notice in the product at least 15 days before it takes effect;
              continuing to use the Service after that date means you accept the change.
            </p>
          </Sec>

          <Sec n={13} title="Governing law and contact">
            <p>
              These Terms are governed by the laws of India, and the courts at Delhi have exclusive jurisdiction,
              subject to any mandatory law that applies to you. Questions about these Terms:{" "}
              <a href="mailto:hello@duespilot.in" className="text-blue hover:underline">hello@duespilot.in</a> or
              via the <Link href="/contact" className="text-blue hover:underline">contact page</Link>.
            </p>
          </Sec>
        </div>
      </Container>
    </Section>
  );
}
