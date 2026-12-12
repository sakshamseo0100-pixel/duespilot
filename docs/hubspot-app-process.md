# Registering DuesPilot as a HubSpot app

**Status:** process notes, nothing built
**Written:** 12 December 2026
**Verified against:** HubSpot developer docs, marketplace listing and certification requirements, December 2026

---

## 1. Why this is worth considering

What exists today works, but both routes have a cost the customer pays:

| Route | Works on | Customer's cost |
|---|---|---|
| Webhook into our inbound URL | HubSpot **Data Hub Professional / Enterprise** only | A HubSpot plan upgrade |
| Zapier | Every HubSpot plan | A paid Zapier plan |
| CSV export and import | Every HubSpot plan | Nothing, but it is manual |

A proper HubSpot app removes the barrier entirely: a **Connect HubSpot** button, the
customer logs in, authorises, done. It works on **every HubSpot plan including
Free**, because it talks to the CRM API directly instead of relying on the
workflow webhook action that HubSpot puts behind a paywall.

That is the real argument for building it — not the marketplace listing, the
removal of the plan barrier.

---

## 2. Public app, not private app

Two kinds exist and only one is relevant:

- **Private app** — a token for *one* HubSpot account. Fine if you were a single
  business integrating your own HubSpot. Useless for a product sold to many.
- **Public app** — lives in a developer account, authenticates via OAuth, installs
  into many customer accounts. This is the one.

Note: legacy public app creation was **sunset on 23 June 2026**. New public apps
are built on the current developer platform — projects and the HubSpot CLI, not
the old in-dashboard form. Any tutorial older than mid-2026 describes a flow that
no longer exists.

---

## 3. The process

### Step 1 — Developer account
Sign up at `developers.hubspot.com`. Free. Separate from your normal HubSpot
account; it is the container apps live in.

### Step 2 — Create the app
Using the HubSpot CLI, create a project and configure the app for **marketplace
distribution** with **OAuth** auth.

### Step 3 — Request minimal scopes
Only what is actually used. For reading customers into DuesPilot that is roughly
contacts and companies read access. Over-requesting is both a review failure and
a reason customers decline the install screen — every scope you ask for is shown
to them before they click Connect.

### Step 4 — Build the OAuth flow
This is the real engineering work, and none of it exists in DuesPilot today:

- A **Connect HubSpot** button that sends the user to HubSpot's authorisation URL
- A **callback route** that exchanges the returned code for an access token and a
  refresh token
- **Token storage per organization** — encrypted, not in plain columns
- **Refresh handling** — access tokens expire; a sync that dies silently after six
  hours is worse than no sync
- **Disconnect**, which revokes rather than just forgetting the token
- The **sync itself**: pull contacts or companies, map them to customers, run on a
  schedule, and not duplicate anything

Asking a user to copy and paste a token is explicitly prohibited, so the redirect
flow has to be built properly.

### Step 5 — Distribute without a listing
This is the part that looks like a blocker and is not. **Apps on the current
platform are capped at 25 installs until listed.** Twenty-five customers is far
more than DuesPilot has. So you can ship a working HubSpot integration to your
first customers immediately, with a plain install link, and never touch the
marketplace.

### Step 6 — List it, later
Listing is a review, not a publish button. The minimum bar:

- OAuth as the **sole** authorisation method, authorisation-code flow
- **Three active installs** in production HubSpot accounts **unaffiliated with
  you** — counted by real OAuth API activity or signed webhook requests in the
  last 30 days. Your own test accounts do not count.
- One app, one use case, one app ID — a listing cannot depend on another app
- Minimal scopes
- Privacy policy and terms (DuesPilot already has both)
- Since 31 March 2026, **demo videos and guided walkthroughs** instead of handing
  over test credentials

The three-install requirement is the thing to understand: **you cannot list until
three real customers are already using it.** Listing is therefore a growth step,
not a launch step.

### Step 7 — Certification, much later
A separate, stricter review on top of listing. Ignore it for now.

---

## 4. Effort

| Item | Rough |
|---|---|
| Developer account, app scaffold, scopes | 1 day |
| OAuth flow: connect, callback, token storage, refresh, disconnect | 1 week |
| Sync: pull contacts/companies, map, schedule, deduplicate | 1–2 weeks |
| Settings UI, error states, reconnect prompts | 3–4 days |
| Listing prep: copy, demo video, walkthrough | 2–3 days |
| **To a working install link** | **~2–3 weeks** |
| **To a marketplace listing** | the above, plus three real customers using it |

Ongoing: HubSpot deprecates and changes platform versions, and a broken OAuth
integration is a support call from every customer at once.

---

## 5. Recommendation

**Not yet.**

The three-install requirement makes the sequence plain: real customers come
before the listing, so the listing cannot be what brings them. And a HubSpot app
only helps customers who (a) use HubSpot and (b) keep their receivables-relevant
customer data in it. For Delhi NCR industrial distributors — the stated target —
that is a small slice. Most of them run Tally and a notebook, not HubSpot.

Two things to do first, in order:

1. **Buy the domain and verify it in Resend.** Reminders reach nobody today. No
   integration matters while the core product cannot send.
2. **Count how many prospects actually ask for HubSpot.** If a real buyer says
   "I will sign up once this connects to HubSpot", build it — that is two to
   three weeks for a named customer. If nobody asks, the CSV import already
   covers getting their data in, and that is the only part most of them need.

If you do build it, build it for the first customer who asked, distribute it on
the 25-install allowance, and treat the marketplace listing as something that
happens later once three of them are using it.
