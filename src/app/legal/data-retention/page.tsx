import type { Metadata } from "next";
import Link from "next/link";
import { Container, Section } from "@/components/ui/Container";

export const metadata: Metadata = {
  title: "Data Retention Policy",
  description: "How long DuesPilot keeps each kind of data, and when it is deleted.",
};

const LAST_UPDATED = "12 December 2026";

const ROWS: { data: string; retained: string; then: string }[] = [
  { data: "Invoices, customers, payments, follow-ups, disputes, notes", retained: "While the account is active", then: "30-day export window after cancellation, then deleted; backups purged within 90 days" },
  { data: "Uploaded attachments (invoice PDFs, dispute evidence)", retained: "While the account is active", then: "Deleted with the account on the same schedule" },
  { data: "Team member accounts", retained: "While active; removed members are deactivated, not erased, so history stays attributable", then: "Erased with the organisation" },
  { data: "Organisation audit log", retained: "Up to 7 years", then: "Deleted — kept longer only where accounting or tax law requires" },
  { data: "Reminder / statement delivery log", retained: "24 months", then: "Deleted" },
  { data: "Billing and subscription records", retained: "7 years (accounting requirement)", then: "Deleted" },
  { data: "Support tickets and messages", retained: "24 months after the ticket closes", then: "Deleted" },
  { data: "AI assistant usage log (timestamps and counts only)", retained: "12 months", then: "Deleted" },
  { data: "Website enquiries and demo requests", retained: "24 months", then: "Deleted, or sooner on request" },
  { data: "Server and security logs", retained: "90 days", then: "Deleted" },
];

export default function DataRetentionPage() {
  return (
    <Section className="pb-20 pt-14">
      <Container className="max-w-3xl">
        <h1 className="text-3xl font-bold text-navy">Data Retention &amp; Deletion Policy</h1>
        <p className="mt-2 text-sm text-ink-soft">Last updated: {LAST_UPDATED}</p>
        <p className="mt-6 text-sm leading-relaxed text-ink-soft">
          This policy sets out how long we keep each kind of data and what happens to it afterwards. It
          supplements our <Link href="/legal/privacy-policy" className="text-blue hover:underline">Privacy Policy</Link> and{" "}
          <Link href="/legal/terms-of-service" className="text-blue hover:underline">Terms of Service</Link>.
        </p>

        <div className="mt-8 overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead className="bg-bg text-left text-xs uppercase tracking-wide text-ink-soft">
              <tr>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Kept for</th>
                <th className="px-4 py-3">Then</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-ink-soft">
              {ROWS.map((r) => (
                <tr key={r.data}>
                  <td className="px-4 py-3 font-medium text-ink">{r.data}</td>
                  <td className="px-4 py-3">{r.retained}</td>
                  <td className="px-4 py-3">{r.then}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-ink-soft">
          <section>
            <h2 className="text-lg font-semibold text-navy">Deleting your account</h2>
            <p className="mt-2">
              Owners can cancel from Billing settings or by writing to{" "}
              <a href="mailto:privacy@duespilot.in" className="text-blue hover:underline">privacy@duespilot.in</a>.
              Access continues to the end of the paid period; the 30-day export window starts after that. During
              the window you can download your invoices, customers and payments as spreadsheets from the product.
              We confirm by email once deletion is complete.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">Backups</h2>
            <p className="mt-2">
              Encrypted backups are taken daily for disaster recovery and roll off automatically. Deleted data
              can persist in a backup for up to 90 days and is never restored to a live system except to recover
              from an outage, in which case the deletion is re-applied.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">Legal holds</h2>
            <p className="mt-2">
              If we are legally required to preserve particular records (for example a tax notice or a court
              order), those records are kept for the period required and then deleted under this policy.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">End Customers</h2>
            <p className="mt-2">
              Data about your customers (the people you invoice) follows your organisation&rsquo;s schedule above,
              because you are the data fiduciary for it. If one of your customers asks us to delete their data,
              we will pass the request to you and help you action it.
            </p>
          </section>
        </div>
      </Container>
    </Section>
  );
}
