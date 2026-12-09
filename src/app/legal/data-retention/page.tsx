import type { Metadata } from "next";
import { Container, Section } from "@/components/ui/Container";
import { LegalDraftNotice } from "@/components/marketing/LegalDraftNotice";

export const metadata: Metadata = { title: "Data Retention Policy" };

export default function DataRetentionPage() {
  return (
    <Section className="pb-20 pt-14">
      <Container className="max-w-3xl">
        <h1 className="text-3xl font-bold text-navy">Data Retention &amp; Deletion Policy (Draft)</h1>
        <div className="mt-6">
          <LegalDraftNotice />
        </div>
        <div className="space-y-6 text-sm leading-relaxed text-ink-soft">
          <section>
            <h2 className="text-lg font-semibold text-navy">Active accounts</h2>
            <p className="mt-2">
              Invoice, customer and payment data is retained for as long as your account remains
              active, to support ongoing receivables management and historical reporting.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">After cancellation</h2>
            <p className="mt-2">
              Following cancellation, data is retained for 90 days to allow export, after which it is
              scheduled for deletion, except where retention is required for accounting, tax or legal
              purposes.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">Backups</h2>
            <p className="mt-2">
              Encrypted backups are retained on a rolling basis to support disaster recovery, and are
              purged in line with the same retention schedule once the primary data is deleted.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-navy">Audit logs</h2>
            <p className="mt-2">
              Audit logs of key account and data actions are retained separately for a longer period
              to support security investigations and compliance requirements.
            </p>
          </section>
        </div>
      </Container>
    </Section>
  );
}
