# DuesPilot — Deployment & Configuration Notes

## What's built vs. what's a placeholder

**Built and working:**
- Full public marketing website (11 pages + 4 solution pages + 3 sample resource articles),
  responsive, with SEO metadata, sitemap and robots.txt.
- Interactive demo dashboard at `/dashboard` with realistic, clearly-labelled mock data: invoice
  management (search/filter/sort/add/mark-paid/record-payment/CSV export), customers, payment
  follow-ups, reconciliation, disputes, reports (6 exportable CSV reports + charts), team/roles,
  and settings.
- Demo request form at `/contact` with client + server-side validation.
- Draft legal pages (Privacy Policy, Terms of Service, Data Retention) — **not reviewed by
  counsel**.

**Explicitly NOT built (by design — these need real credentials/decisions to implement safely):**
- Authentication. `/login` is a static demo screen that links straight into `/dashboard`; there is
  no real session, password hashing, or user database.
- A real database. All dashboard data is generated client-side from `src/lib/mock-data.ts` and
  reset on every page load. See `docs/DATABASE_SCHEMA.md` for the proposed schema.
- Email/WhatsApp sending. Reminder scheduling in the UI only changes in-memory state; no message
  is ever actually sent.
- Payment processing of any kind — by design, DuesPilot does not process payments.
- Tally/Zoho Books integrations — placeholders only, shown as "Coming soon" in Settings.
- Analytics — GA4/GTM event-firing code exists in the demo-request form (`gtag`/`dataLayer` calls)
  but no tracking ID is wired in; nothing is sent anywhere until one is configured.

## Environment variables

| Variable | Required for | Notes |
|---|---|---|
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | WhatsApp contact CTA on `/contact` | Plain digits with country code, e.g. `9190000000000`. Omit to hide the CTA (a "coming soon" placeholder is shown instead). |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Analytics | Not yet wired into the codebase — add a GA4/GTM snippet to `src/app/layout.tsx` and reference this variable before enabling. |
| Database connection (e.g. `DATABASE_URL`, or Supabase `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`) | Real persistence, auth | Not referenced anywhere yet — required before `/api/demo-request` or `/login` can be made real. **Never expose a service-role key to the client/browser bundle.** |
| Transactional email provider key (e.g. Resend, SES, Postmark) | Demo request notifications, reminder emails | Not referenced yet. |
| WhatsApp Business Platform credentials | Reminder sending | Requires Meta Business verification; not referenced yet. |

## Deploying to Vercel

1. Push this repository to a Git provider (GitHub/GitLab/Bitbucket) connected to Vercel, or deploy
   directly via the Vercel CLI/dashboard.
2. Framework preset: **Next.js** (auto-detected). Build command: `next build`. Output: managed by
   Next.js automatically.
3. Add any environment variables from the table above in the Vercel project settings before the
   first production deploy that needs them.
4. No server has been provisioned and no project has been created on Vercel from this session —
   do that as a separate explicit step when ready to go live.

## Known limitations to flag before go-live

- `/dashboard` has `robots: { index: false }` and is disallowed in `robots.txt`, but it is **not
  authentication-protected** — anyone with the URL can view it. Add real auth before sharing this
  URL outside the team, or keep it demo-only.
- The demo request API route (`src/app/api/demo-request/route.ts`) validates and logs submissions
  server-side but does not persist them anywhere. Leads will be lost until a database or CRM
  integration is added.
- Legal pages are drafts and are clearly marked as such in the UI; have them reviewed before
  removing the draft notice.
- Pricing figures, the onboarding fee range, and all dashboard numbers are explicitly illustrative
  and labelled as demo/proposed data throughout the UI — keep these labels if the content is
  reused, to avoid misrepresenting them as live figures or guaranteed pricing.
