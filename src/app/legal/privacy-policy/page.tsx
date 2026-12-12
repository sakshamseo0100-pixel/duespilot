import type { Metadata } from "next";
import Link from "next/link";
import { Container, Section } from "@/components/ui/Container";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How DuesPilot collects, uses, stores and protects data.",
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

export default function PrivacyPage() {
  return (
    <Section className="pb-20 pt-14">
      <Container className="max-w-3xl">
        <h1 className="text-3xl font-bold text-navy">Privacy Policy</h1>
        <p className="mt-2 text-sm text-ink-soft">Last updated: {LAST_UPDATED}</p>
        <p className="mt-6 text-sm leading-relaxed text-ink-soft">
          This policy explains what data DuesPilot collects, why, who it is shared with and how long it is
          kept. It covers our website, the DuesPilot application and the customer statement pages we host on
          behalf of our business customers. It is written to meet the Digital Personal Data Protection Act,
          2023 and the IT Act rules that apply to us in India.
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-ink-soft">
          <Sec n={1} title="Who we are, and our role">
            <p>
              DuesPilot provides receivables management software to businesses (&ldquo;Business
              Customers&rdquo;). For data about the people who use our website and sign up, we are the data
              fiduciary. For the invoice, customer and contact data a Business Customer uploads about <em>its</em>
              customers (&ldquo;End Customers&rdquo;), the Business Customer is the data fiduciary and we process
              that data on its instructions, as its processor. If you are an End Customer with a question about
              your data, please contact the business that sent you the statement or reminder; we will help them
              respond.
            </p>
          </Sec>

          <Sec n={2} title="What we collect">
            <p><strong>From visitors and leads:</strong> name, business name, email, phone, city, industry and any message you send through our contact or demo-request forms.</p>
            <p><strong>From account holders:</strong> name, work email, role, organisation name and (if you use it) your Google account identifier for sign-in. We never see your password; it is stored as a salted hash. Passwords for Google sign-in are never shared with us.</p>
            <p><strong>Data you upload about End Customers:</strong> business names, contact person, phone, email, GSTIN, addresses, invoices, payments, notes, call logs, follow-ups and disputes.</p>
            <p><strong>Usage and technical data:</strong> pages visited, actions taken in the product (kept in an audit log for your organisation), device and browser type, IP address, and timestamps. If our website analytics is enabled we use Google Analytics 4 in a configuration that does not share data across sites and truncates IP addresses.</p>
            <p><strong>Support:</strong> the content of support tickets and messages you send us.</p>
          </Sec>

          <Sec n={3} title="How we use it">
            <ul className="list-disc space-y-1 pl-5">
              <li>To provide the Service: show you your receivables, compute reports and risk scores, run reminders and statements you configure, and notify your team.</li>
              <li>To send End Customers the communications a Business Customer configures (payment reminders, monthly statements, a link to their statement page). These are sent in the Business Customer&rsquo;s name.</li>
              <li>To power the in-app AI assistant. Your questions and the specific records needed to answer them are sent to an AI model provider (see section 5) for that request only; they are not used to train models.</li>
              <li>To operate, secure and improve the Service, including fraud and abuse prevention, debugging and aggregate product analytics.</li>
              <li>To respond to your enquiries, send onboarding and service emails, and &mdash; with your consent where required &mdash; product updates you can opt out of at any time.</li>
              <li>To meet legal obligations, such as tax and accounting records.</li>
            </ul>
            <p>We do not sell personal data, and we do not use End Customer data for our own marketing.</p>
          </Sec>

          <Sec n={4} title="Where data lives, and how it is protected">
            <p>
              Every Business Customer&rsquo;s data is isolated by organisation; one customer can never see
              another&rsquo;s records. Data is encrypted in transit (TLS) and at rest. Access inside DuesPilot is
              limited to staff who need it to provide support, and every support access to a customer account
              is time-boxed and logged. Uploaded files are stored in private storage and served through
              expiring links. We keep daily backups.
            </p>
          </Sec>

          <Sec n={5} title="Who we share data with (sub-processors)">
            <p>We use the following providers to run the Service. Each is bound by contract to protect data and use it only to provide its service to us:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li><strong>Vercel</strong> &mdash; application hosting (United States).</li>
              <li><strong>Neon</strong> &mdash; managed PostgreSQL database (United States).</li>
              <li><strong>Resend</strong> &mdash; transactional email delivery (reminders, statements, invites, alerts).</li>
              <li><strong>Anthropic</strong> &mdash; the AI model behind the in-app assistant and insights, for the content of each request only.</li>
              <li><strong>Google</strong> &mdash; optional sign-in, and website analytics when enabled.</li>
              <li><strong>HubSpot</strong> &mdash; our own CRM, for enquiries submitted through the website (not for End Customer data).</li>
              <li><strong>Meta (WhatsApp Business Platform)</strong> &mdash; only if a Business Customer enables WhatsApp reminders, for the messages it sends.</li>
            </ul>
            <p>
              We may also disclose data where required by law or to protect the rights and safety of DuesPilot,
              our customers or the public, and to a successor if our business is acquired (with notice to you).
            </p>
          </Sec>

          <Sec n={6} title="International transfers">
            <p>
              Some providers above process data outside India. We only use providers that commit to appropriate
              safeguards, and we restrict what is transferred to what the Service needs.
            </p>
          </Sec>

          <Sec n={7} title="Retention and deletion">
            <p>
              Account and organisation data is kept while the account is active. After cancellation or deletion
              you have 30 days to export, after which active data is deleted and backups purged within 90 days.
              Audit logs and billing records are retained for up to 7 years where accounting law requires.
              Website enquiries are kept for 24 months unless you ask us to delete them sooner. The AI assistant
              keeps a usage log (timestamps and counts, not your question text) for billing.
            </p>
          </Sec>

          <Sec n={8} title="Cookies">
            <p>
              The application uses a strictly necessary session cookie to keep you signed in and a preference
              cookie for appearance settings. The marketing website uses analytics cookies only where enabled,
              and you can block them in your browser without affecting the product.
            </p>
          </Sec>

          <Sec n={9} title="Your rights">
            <p>
              You can access, correct or export your organisation&rsquo;s data from inside the product at any
              time, and delete it by closing the account. You may also ask us to correct, erase or restrict
              processing of your personal data, withdraw consent for optional communications, or raise a
              grievance, by writing to the address below. We respond within 30 days. If you are an End Customer,
              we will route your request to the Business Customer responsible for your data and help them act on it.
            </p>
          </Sec>

          <Sec n={10} title="Children">
            <p>The Service is for businesses and is not directed at anyone under 18. We do not knowingly collect data from children.</p>
          </Sec>

          <Sec n={11} title="Changes">
            <p>
              We will post any material change to this policy here and notify account holders by email or in
              the product at least 15 days before it takes effect.
            </p>
          </Sec>

          <Sec n={12} title="Contact and grievance officer">
            <p>
              Privacy questions and requests: <a href="mailto:privacy@duespilot.in" className="text-blue hover:underline">privacy@duespilot.in</a>.
              General enquiries: <a href="mailto:hello@duespilot.in" className="text-blue hover:underline">hello@duespilot.in</a> or
              the <Link href="/contact" className="text-blue hover:underline">contact page</Link>. DuesPilot, Delhi NCR, India.
            </p>
          </Sec>
        </div>
      </Container>
    </Section>
  );
}
