import type { Metadata } from "next";
import Link from "next/link";
import { Container, Section } from "@/components/ui/Container";

export const metadata: Metadata = {
  title: "API & Webhooks",
  description:
    "DuesPilot's REST API and webhooks — read and write customers, invoices and payments, and get notified the moment anything changes.",
};

const BASE = "https://duespilot-nine.vercel.app";

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-lg border border-border bg-bg p-4 text-xs leading-relaxed text-ink">
      <code>{children}</code>
    </pre>
  );
}

function H2({ children, id }: { children: React.ReactNode; id: string }) {
  return (
    <h2 id={id} className="mt-10 scroll-mt-24 text-xl font-bold text-ink">
      {children}
    </h2>
  );
}

const ENDPOINTS: { method: string; path: string; scope: string; what: string }[] = [
  { method: "GET", path: "/api/v1/customers", scope: "read", what: "List customers, with their custom fields." },
  { method: "POST", path: "/api/v1/customers", scope: "write", what: "Create a customer." },
  { method: "GET", path: "/api/v1/invoices", scope: "read", what: "List invoices. Filter with ?customerId=." },
  { method: "POST", path: "/api/v1/invoices", scope: "write", what: "Raise an invoice." },
  { method: "GET", path: "/api/v1/payments", scope: "read", what: "List payments and how much of each is allocated." },
  { method: "POST", path: "/api/v1/payments", scope: "write", what: "Record a payment, allocated automatically or explicitly." },
];

const EVENTS: { name: string; when: string }[] = [
  { name: "customer.created", when: "A new customer was added." },
  { name: "customer.updated", when: "A customer's details changed." },
  { name: "invoice.created", when: "An invoice was raised." },
  { name: "invoice.paid", when: "An invoice was settled in full." },
  { name: "invoice.overdue", when: "An invoice passed its due date unpaid." },
  { name: "payment.recorded", when: "A payment was recorded, however it was entered." },
  { name: "promise.broken", when: "A promised payment date passed with the bill still open." },
];

export default function ApiDocsPage() {
  return (
    <Section>
      <Container className="max-w-3xl">
        <h1 className="text-3xl font-bold text-ink">API &amp; webhooks</h1>
        <p className="mt-2 text-ink-soft">
          DuesPilot talks HTTP, so anything that can make an HTTP request can connect to it — your own software,
          middleware that reads Tally, or a no-code tool like Zapier, Make or n8n. Read and write your data with
          an API key; get a signed call to your own URL the moment something changes here.
        </p>
        <p className="mt-2 text-sm text-ink-soft">
          Create keys and endpoints under{" "}
          <Link href="/dashboard/settings/developers" className="font-medium text-blue hover:underline">
            Settings → API &amp; webhooks
          </Link>
          . The API and outbound webhooks are a{" "}
          <Link href="/pricing" className="font-medium text-blue hover:underline">
            Growth-plan
          </Link>{" "}
          feature.
        </p>

        <H2 id="auth">Authentication</H2>
        <p className="mt-2 text-sm text-ink-soft">
          Send your key as a bearer token. Keys are scoped: a read-only key calling a write endpoint gets a 403,
          not a 401 — the key is valid, it just may not do that.
        </p>
        <Code>{`curl ${BASE}/api/v1/customers \\
  -H "Authorization: Bearer dp_live_xxxxxxxxxxxx"`}</Code>
        <p className="mt-2 text-sm text-ink-soft">
          We store only a hash of each key, so a key is shown exactly once when you create it and cannot be
          recovered afterwards. Rate limit: 120 requests per minute per key.
        </p>

        <H2 id="endpoints">Endpoints</H2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <th className="py-2 pr-3">Method</th>
                <th className="py-2 pr-3">Path</th>
                <th className="py-2 pr-3">Needs</th>
                <th className="py-2">What it does</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {ENDPOINTS.map((e) => (
                <tr key={`${e.method} ${e.path}`}>
                  <td className="py-2 pr-3 font-mono text-xs text-ink">{e.method}</td>
                  <td className="py-2 pr-3 font-mono text-xs text-ink">{e.path}</td>
                  <td className="py-2 pr-3 text-xs text-ink-soft">{e.scope}</td>
                  <td className="py-2 text-xs text-ink-soft">{e.what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-ink-soft">
          List endpoints page with <span className="font-mono text-xs">?limit=</span> (max 200) and{" "}
          <span className="font-mono text-xs">?offset=</span>, and return a{" "}
          <span className="font-mono text-xs">pagination</span> object with the total.
        </p>

        <H2 id="ids">Using your own IDs</H2>
        <p className="mt-2 text-sm text-ink-soft">
          Your system probably has its own identifiers and has never seen ours. Send{" "}
          <span className="font-mono text-xs">externalId</span> when creating a customer and you can then refer
          to that customer as <span className="font-mono text-xs">customerExternalId</span> everywhere else,
          without ever storing a DuesPilot ID.
        </p>
        <Code>{`# Create a customer using your own reference
curl -X POST ${BASE}/api/v1/customers \\
  -H "Authorization: Bearer dp_live_xxxxxxxxxxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "externalId": "ACME-001",
    "businessName": "Acme Traders",
    "phone": "9876543210",
    "paymentTermsDays": 30
  }'

# Raise an invoice against it
curl -X POST ${BASE}/api/v1/invoices \\
  -H "Authorization: Bearer dp_live_xxxxxxxxxxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "invoiceNumber": "INV-2026-0042",
    "customerExternalId": "ACME-001",
    "amount": 125000,
    "invoiceDate": "2026-12-01",
    "dueDate": "2026-12-31"
  }'`}</Code>

        <H2 id="idempotency">Repeating a request is safe</H2>
        <p className="mt-2 text-sm text-ink-soft">
          A nightly sync that re-runs, or a retry after a timeout, must not create the same record twice. So
          creating is matched on a natural key — <span className="font-mono text-xs">externalId</span> for a
          customer, <span className="font-mono text-xs">invoiceNumber</span> for an invoice,{" "}
          <span className="font-mono text-xs">referenceNumber</span> (the UTR) for a payment. If it already
          exists you get <span className="font-mono text-xs">200</span> with the existing id and{" "}
          <span className="font-mono text-xs">&quot;created&quot;: false</span> instead of a duplicate.
        </p>

        <H2 id="payments">Recording a payment</H2>
        <p className="mt-2 text-sm text-ink-soft">
          By default a payment is allocated against that customer&apos;s open bills oldest first. Pass{" "}
          <span className="font-mono text-xs">allocations</span> to decide yourself, or{" "}
          <span className="font-mono text-xs">&quot;autoAllocate&quot;: false</span> to leave it unallocated.
          Allocating more than a bill&apos;s outstanding amount is refused, and disputed or cancelled bills are
          never settled this way.
        </p>
        <Code>{`curl -X POST ${BASE}/api/v1/payments \\
  -H "Authorization: Bearer dp_live_xxxxxxxxxxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "customerExternalId": "ACME-001",
    "amount": 125000,
    "paymentDate": "2026-12-20",
    "method": "NEFT",
    "referenceNumber": "SBIN526051234567"
  }'`}</Code>

        <H2 id="errors">Errors</H2>
        <p className="mt-2 text-sm text-ink-soft">
          Errors come back as <span className="font-mono text-xs">{`{ "error": { "message": ... } }`}</span>.
          A plan limit is a real answer rather than a fault, so it returns{" "}
          <span className="font-mono text-xs">402</span> with the numbers — retrying will not help until the
          plan changes.
        </p>
        <Code>{`{
  "error": {
    "code": "LIMIT_EXCEEDED",
    "message": "You've reached your Free plan limit of 10 customers.",
    "resource": "customers",
    "limit": 10,
    "current": 10,
    "plan": "FREE"
  }
}`}</Code>

        <H2 id="webhooks">Webhooks</H2>
        <p className="mt-2 text-sm text-ink-soft">
          Add an https endpoint and pick the events you want. We POST JSON to it; a delivery that fails is
          retried after 1 minute, 5 minutes, 30 minutes, 2 hours and 6 hours before we give up, and every
          attempt is visible in your dashboard. An endpoint that fails 20 times in a row is paused so we stop
          calling a server that has gone away.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[460px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <th className="py-2 pr-3">Event</th>
                <th className="py-2">Sent when</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {EVENTS.map((e) => (
                <tr key={e.name}>
                  <td className="py-2 pr-3 font-mono text-xs text-ink">{e.name}</td>
                  <td className="py-2 text-xs text-ink-soft">{e.when}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <H2 id="verify">Verifying a webhook</H2>
        <p className="mt-2 text-sm text-ink-soft">
          Anyone who learns your URL could POST to it, so every call is signed with your endpoint&apos;s secret.
          Check the signature before trusting the body, and reject anything with a timestamp more than five
          minutes old so a captured call cannot be replayed later.
        </p>
        <Code>{`// Node.js
import { createHmac, timingSafeEqual } from "crypto";

function verify(req, rawBody, secret) {
  const ts = req.headers["x-duespilot-timestamp"];
  const given = (req.headers["x-duespilot-signature"] || "").replace("sha256=", "");

  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;

  const expected = createHmac("sha256", secret)
    .update(\`\${ts}.\${rawBody}\`)
    .digest("hex");

  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(given, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}`}</Code>
        <p className="mt-3 text-sm text-ink-soft">
          Reply <span className="font-mono text-xs">2xx</span> quickly — anything else is treated as a failure
          and retried. Do the slow work after you have replied.
        </p>
        <Code>{`POST /your-endpoint
X-DuesPilot-Event: invoice.paid
X-DuesPilot-Delivery: <unique id for this attempt>
X-DuesPilot-Timestamp: 1797086161
X-DuesPilot-Signature: sha256=<hex>

{
  "event": "invoice.paid",
  "createdAt": "2026-12-12T14:53:14.616Z",
  "data": {
    "id": "qevyjm7wvm90h42zzh0i4u2g",
    "invoiceNumber": "INV-2026-0042",
    "amount": 125000,
    "customerId": "dbduy9ky6mhuq8zzkimq1fn0"
  }
}`}</Code>

        <H2 id="custom-fields">Custom fields</H2>
        <p className="mt-2 text-sm text-ink-soft">
          Fields your organization has defined appear on reads under{" "}
          <span className="font-mono text-xs">customFields</span>, keyed by the field key shown in Settings, and
          can be set the same way when creating. Values are validated against the field&apos;s type, so a
          dropdown only accepts its own options and a date only a real date.
        </p>
        <Code>{`{
  "businessName": "Acme Traders",
  "externalId": "ACME-001",
  "customFields": {
    "sales_route": "South",
    "dealer_since": "2021-04-01"
  }
}`}</Code>

        <p className="mt-10 text-sm text-ink-soft">
          Something missing that you need? Tell us what you are integrating with on the{" "}
          <Link href="/contact" className="font-medium text-blue hover:underline">contact page</Link> — the API
          grows from what people actually ask for.
        </p>
      </Container>
    </Section>
  );
}
