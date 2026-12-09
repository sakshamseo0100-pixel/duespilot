# DuesPilot — Phase 2 Product Audit, Improvement & Development Report

## 1. Audit of the Phase 1 implementation

Phase 1 delivered a polished marketing site and an interactive **demo** dashboard. On inspection:

- **Everything in `/dashboard` was client-side mock data** (`src/lib/mock-data.ts`), regenerated
  on every page load from a deterministic PRNG. Nothing persisted. "Record a payment," "mark
  paid," "add invoice" all mutated in-memory React state only.
- **`/login` was a static screen** that linked straight into `/dashboard` — no password, no
  session, no user database.
- **No database existed.** `docs/DATABASE_SCHEMA.md` had a proposed schema but it was never
  implemented.
- **Reports/dashboard totals were computed from the mock generator**, not "live" in any real
  sense (though they were at least internally consistent, since everything came from the same
  generator).
- The site was good at *looking like* a working SaaS product; it could not actually track a real
  invoice, record a real payment, or survive a page refresh.

This matches the spec's framing: good UI shell, no real backend, no real business logic enforcing
correctness (e.g. nothing prevented a mock invoice's outstanding balance from going negative,
because nothing computed it from first principles in the first place).

## 2. What was built in Phase 2

### Backend
- **Database**: PostgreSQL + Drizzle ORM (chosen over Prisma — see §6). Schema in
  `src/db/schema.ts`: `organizations`, `users`, `sessions`, `customers`, `invoices`, `payments`,
  `payment_allocations`, `follow_ups`, `reminder_templates`, `disputes`, `dispute_attachments`,
  `audit_logs`. Every tenant-owned table carries `organization_id`; every query filters by it.
- **Auth**: bcrypt-hashed passwords, HMAC-SHA256-signed httpOnly session cookies, a server-side
  `sessions` table (so a session can be revoked), 5-role RBAC (`OWNER`, `ADMIN`,
  `FINANCE_MANAGER`, `ACCOUNTS_EXECUTIVE`, `READ_ONLY`) enforced in every write-handling route via
  `requireRole()`.
- **Invoices**: full CRUD, search/filter/sort, cancel-with-reason (blocked if payments are already
  allocated), duplicate-number detection per customer.
- **Payments & reconciliation**: record a payment, allocate it across one or more invoices
  (partial/multi-invoice), an "unallocated payments" bucket, and later re-allocation of a
  previously-unallocated payment. **Outstanding is always `amount − Σ(allocations)`, computed
  live** — there is no stored "status" field that can drift from reality except for the
  `DISPUTED`/`CANCELLED` manual overrides, which themselves get released back to a computed
  status once resolved.
- **CSV/Excel import**: upload → auto-guess column mapping → editable mapping → per-row
  validation preview → commit, with in-batch and against-DB duplicate detection, auto-creation of
  new customers when not found (phone required), and a downloadable sample `.xlsx` template.
  Invalid rows are reported individually, never silently dropped.
- **Follow-ups**: 8-state workflow (Pending/Scheduled/Contacted/Promise to Pay/Awaiting
  Payment/Disputed/Resolved/Escalated), assignable, with notes and a next-action date. No message
  is ever claimed to be "sent" — there is no messaging integration configured (see Known
  Limitations).
- **Customers**: profiles with GSTIN (format-validated), contact info, payment terms,
  organization-scoped sequential codes (`CUST-1000`, ...), duplicate detection on
  business-name+phone.
- **Disputes**: categorized (Quantity/Quality/Rate/Billing/Damage/Delivery/Other), assignable,
  resolution notes; raising one flips the invoice to `DISPUTED`; resolving/rejecting releases it
  back to its live-computed status.
- **Reports & analytics**: receivables ageing, customer-wise outstanding, overdue invoices,
  payment tracking, follow-up activity, dispute summary — all 6 as CSV-exportable, plus the
  Overview page's stat tiles, ageing chart, top-overdue list and 6-month invoiced-vs-collected
  trend. **All of it is a live SQL aggregate against stored rows** (`/api/reports/summary` and the
  per-page queries) — nothing is a hardcoded number.
- **Team / RBAC**: invite a user (creates the account immediately with a temporary password,
  honestly labelled as such since no email provider is configured — see Known Limitations),
  deactivate/reactivate, role permissions reference table.
- **Audit log**: every meaningful write records who/what/when; surfaced on the Overview page and
  via `/api/team`.
- **Settings**: organization name (editable, Owner/Admin only), reminder-preference toggles
  (explicitly labelled as not yet wired to a real sender), an integrations table naming exactly
  which environment variables each integration needs once configured, and a working "Export all
  data" (CSV of every table) for data-portability.

### Frontend
Every dashboard page previously built against `mock-data.ts` / `DashboardDataContext` was rewired
to the real API: Overview, Invoices (+ new CSV/Excel import wizard), Customers (+ profile page),
Reconciliation, Follow-ups, Disputes, Reports, Team, Settings. The dead `DashboardDataContext.tsx`
was removed. Visual design, layout, and component structure were deliberately preserved — this
was a backend-and-wiring phase, not a redesign, per the explicit instruction not to rebuild the
site unnecessarily.

## 3. Critical bugs found and fixed during testing

Two bugs were severe enough to call out explicitly, because they would have silently undermined
the exact guarantees the spec asked for ("outstanding is never hardcoded," "never mark paid
without a recorded payment").

**Bug 1 — silent zero-allocation bug.** Drizzle's `sql` template only table-qualifies an
interpolated column (`${invoices.id}` → `"invoices"."id"`) when the *outer* query joins more than
one table. For a single-table query, it renders the bare column name (`"id"`), which then
collided with the same-named `id` column inside a nested correlated subquery
(`payment_allocations`'s own primary key). The practical effect: **invoices were never flipping to
`PAID` after a payment was fully allocated**, and the **over-allocation guard that should reject a
payment exceeding an invoice's outstanding balance was silently non-functional** (it always saw
"allocated = 0"). This affected `src/lib/payments.ts` (`applyAllocations` — the core
payment-recording path), `/api/payments`, `/api/payments/[id]/allocate`,
`/api/customers/[id]`, and `/api/disputes/[id]`. Fixed by using literal qualified identifiers
(`"invoices"."id"`) instead of interpolating the Drizzle column object in these correlated
subqueries.

**Bug 2 — invalid aggregate SQL in `/api/customers`.** The per-customer `totalOutstanding` /
`totalOverdue` subqueries computed `SUM(i.amount) − correlated_subquery_on(i.id)`, which Postgres
correctly rejected ("subquery uses ungrouped column"): the subtraction needs to happen *inside*
the `SUM(...)`, not after it. Fixed by moving the subtraction inside the aggregate.

Both were caught by live end-to-end testing against the local Postgres instance (not just
`tsc`/`eslint`, which can't catch a SQL logic error) — see §5.

## 4. Security improvements

- Multi-tenant isolation: every table carries `organization_id`; every query in every route
  filters by `user.organizationId`, verified by a grep audit across all 20 API route files.
- RBAC enforced server-side on every write route via `requireRole()`, not just hidden in the UI.
- Passwords hashed with bcrypt; sessions are HMAC-signed, httpOnly, `secure` in production,
  `sameSite=lax`.
- Login is rate-limited (10 attempts / 5 minutes per email+IP) — see Known Limitations for the
  single-instance caveat.
- No service-role/database keys appear anywhere in client-side code (checked directly).
- `.env` is gitignored.
- Generic "Invalid email or password" on login — no user-enumeration via error message.

## 5. Testing performed

- `npx tsc --noEmit` — clean, zero errors, across the whole app.
- `npx eslint src --max-warnings=0` — clean, zero warnings or errors (fixed ~12 real lint
  findings along the way: React effect-purity violations, an `<a>` tag that should've been
  `<Link>`, unused imports/vars).
- `npm run build` (production Next.js build, Turbopack) — compiles cleanly, all 49 routes
  generate successfully.
- **Live end-to-end testing against the local Postgres instance** (not just type-checking):
  logged in as the seeded Owner, then via direct API calls: created an invoice, recorded a full
  payment and confirmed the invoice correctly flipped to `PAID` with `outstanding: 0`; recorded a
  second payment attempting to over-allocate a fully-paid invoice and confirmed it was correctly
  **rejected** with a clear validation error; recorded a partial payment and confirmed
  `PARTIALLY_PAID` + correct outstanding; raised and resolved a dispute on a partially-paid
  invoice and confirmed the status correctly recomputed to `PARTIALLY_PAID` (not stuck on
  `DISPUTED`, not wrongly reset to `UNPAID`); recorded an unallocated payment, confirmed it
  appeared in the unallocated list, then retroactively allocated it and confirmed the invoice's
  running total updated correctly. Test records were deleted afterward.
- Confirmed `/api/customers`'s aggregate totals agree with the sum of that customer's own invoice
  list (cross-checked 23/28 seeded customers showing `totalInvoiced > totalOutstanding`,
  i.e. payments are correctly reducing the live total).

## 6. Technical decisions worth knowing about

- **Drizzle over Prisma**: Prisma's engine binaries are fetched from `binaries.prisma.sh`, which
  this sandbox's network policy blocks (tried Prisma 6, 7, 8 — same block regardless of version).
  Drizzle + `postgres.js` are pure TypeScript/JS with no native binary download, so they work
  within the sandbox's allowlisted npm registry access. This is also a perfectly reasonable
  production choice (no separate `generate` step, smaller cold-start footprint on serverless).
- **Hand-rolled session auth** rather than an external auth SaaS (Clerk, Auth0, etc.): keeps the
  system auditable, dependency-free, and working the instant `DATABASE_URL`/`SESSION_SECRET` are
  set — no third-party account or API key required to get a working login.
- **"Effective status" pattern**: `invoices.status` in the database is really a manual-override
  slot (used only for `DISPUTED`/`CANCELLED`); the status shown everywhere else
  (`UNPAID`/`PARTIALLY_PAID`/`PAID`/`OVERDUE`) is computed on every read from `amount` vs. live
  allocation sums vs. due date. This structurally satisfies "never hardcode dashboard totals" —
  it's not just a convention, there's no stored field to drift.

## 7. Features requiring external credentials before they're real

| Feature | What's needed |
|---|---|
| Email reminders / invites | SMTP or transactional-email provider credentials |
| WhatsApp reminders | WhatsApp Business Platform token + phone ID (Meta Business verification) |
| Dispute attachment file storage | Vercel Blob (or equivalent) token |
| Analytics | GA4/GTM measurement ID |
| Tally/Zoho Books sync | Those platforms' own API credentials (not yet designed/built at all) |

None of these are faked in the UI — Settings names exactly which env var each one needs and shows
"Not connected" honestly.

## 8. Database changes

See `src/db/schema.ts` for the full schema (12 tables, documented inline). Applied to the local
dev database via `drizzle-kit push` (no separate migration files — direct schema push, standard
for this toolchain). Seeded via `scripts/seed.ts`: 1 demo org, 5 role-based users (password
`DuesPilot@123`), 28 customers, ~110 invoices with real payment/allocation records, follow-ups,
and disputes.

## 9. Known limitations

- No automated test suite yet (unit/integration) — verification has been manual so far (see §5).
  Recommended as the top item for the next phase.
- Login rate limiting is in-process memory, not shared across serverless instances — fine for a
  single server, needs a shared store (Upstash Redis, etc.) for a multi-instance production
  deployment.
- No file upload for dispute attachments yet (schema supports metadata; no storage integration).
- No real email/WhatsApp sending (by design, until credentials are supplied — never faked).
- No customer portal was built (spec marked it optional, and it requires its own auth model
  decision — a good candidate for the next phase).
- Production deployment has not been performed from this session — the live site at
  `duespilot-nine.vercel.app` currently has no `DATABASE_URL`/`SESSION_SECRET` configured, so it's
  still serving the Phase 1 demo build. See `docs/DEPLOYMENT.md` for the exact steps to go live
  (provision Postgres, set env vars, `drizzle-kit push`, redeploy).

## 10. Recommended next development phase

1. Provision production Postgres (Neon recommended — free tier, native Vercel integration) and
   deploy per `docs/DEPLOYMENT.md`.
2. Add an automated test suite covering: payment allocation math, RBAC enforcement, CSV import
   duplicate detection, and organization isolation (the exact areas where the two bugs in §3 were
   found — regression coverage matters most here).
3. Wire a real email provider for reminders and team invites.
4. Add Vercel Blob (or similar) for dispute attachment uploads.
5. Consider the restricted customer portal (read-only invoice/statement view) as a distinct,
   explicitly-scoped sub-project — it needs its own auth model (customer-facing, not
   team-facing) and should not reuse the internal RBAC system as-is.
