# DuesPilot — Complete Business Model, Industry Fitment & Product Strategy Blueprint

**Prepared as:** a combined SaaS strategy / B2B fintech product / industry research / PM / receivables-management / growth-strategy / UX analysis
**Scope:** full audit of the live DuesPilot codebase, database and production site (`duespilot-nine.vercel.app`), plus external market and competitor research
**Audit method:** direct inspection of source code, database schema and live production data (read-only — no code, data, pricing or features were changed to produce this document)
**Status:** analysis and strategy document. No application code, database records, or live features were modified in producing it.

---

## How to read this document

Every substantive claim below is labeled so you can tell what kind of statement it is:

- 🟢 **VERIFIED** — confirmed directly from the DuesPilot source code, database schema, or live production database (read-only queries). These are facts about what is actually built and running today, not what is planned or marketed.
- 🔵 **SOURCED** — an external, citable fact (competitor info, industry data), with a source link in the Sources section.
- 🟡 **ASSUMPTION** — a reasoned judgment or inference that is *not* independently verified — either my own analytical judgment, or industry knowledge that isn't tied to a specific citable source. These are flagged explicitly and should be validated before being treated as fact.
- 🟣 **RECOMMENDATION** — a strategic recommendation. These are opinions, meant to be argued with, not facts.

Numbers about DuesPilot's own current scale (customers, invoices, orgs) come from a direct, read-only query of the production database at the time of this audit (2026-12-11) — no business metrics in this document are invented or estimated.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Part 1 — Audit Method & Scope](#2-part-1--audit-method--scope)
3. [Part 2 — What DuesPilot Actually Is](#3-part-2--what-duespilot-actually-is)
4. [Part 3 — Industry Selection](#4-part-3--industry-selection)
5. [Part 4 — Customer Personas & ICPs](#5-part-4--customer-personas--icps)
6. [Part 5 — Industry Problem → Solution Matrix](#6-part-5--industry-problem--solution-matrix)
7. [Part 6 — Complete Feature Inventory](#7-part-6--complete-feature-inventory)
8. [Part 7 — Feature Prioritisation Roadmap](#8-part-7--feature-prioritisation-roadmap)
9. [Part 8 — Business Model & Revenue](#9-part-8--business-model--revenue)
10. [Part 9 — Competitor Landscape](#10-part-9--competitor-landscape)
11. [Part 10 — Customer Journey](#11-part-10--customer-journey)
12. [Part 11 — Managed Receivables Operations](#12-part-11--managed-receivables-operations)
13. [Part 12 — Go-to-Market Strategy (First 90 Days)](#13-part-12--go-to-market-strategy-first-90-days)
14. [Part 13 — Product Gaps & Business Risks](#14-part-13--product-gaps--business-risks)
15. [Part 14 — Final Business Strategy](#15-part-14--final-business-strategy)
16. [Sources](#16-sources)
17. [Assumptions & Items Requiring Validation](#17-assumptions--items-requiring-validation)

---

## 1. Executive Summary

DuesPilot is, today, a **real, working, well-engineered receivables-management SaaS product** with a genuine 4-tier subscription system, a Super Admin operations panel, and a complete invoice-to-cash workflow (invoices → follow-ups → payments → reconciliation → disputes → reporting) — all 🟢 **VERIFIED** by direct code and database inspection, not just by reading the marketing site. The product is honestly engineered: status fields are computed live from real allocation records rather than hardcoded, plan limits are enforced server-side (not just in the UI), and the codebase's own comments repeatedly flag what is *not* yet real (no payment gateway, no live bank feed, no WhatsApp sending, limited email deliverability) rather than papering over gaps.

At the same time, 🟢 **VERIFIED**: production traffic is essentially pre-revenue. The live database holds 5 organisations (4 real signups, 1 seed/demo), 9 users, 30 customers, 112 invoices and 59 payments — and the 2 organisations on a paid plan key got there via a Super Admin manually flipping their plan after an out-of-band conversation, not through self-serve checkout, because **no payment gateway is wired up yet**. There is, as of this audit, no proof of market pull, no case study, and no recurring revenue to point to. This document is deliberately built from what's *in the system*, not from invented traction.

The product's own marketing copy has *already* committed, informally, to a positioning: Delhi NCR–based B2B manufacturers, industrial distributors, wholesalers and industrial suppliers, explicitly **not** lending, not payments, not an accounting-software replacement. That instinct is good and matches where the evidence points — but this document evaluates it independently rather than rubber-stamping it, and flags where the product doesn't yet back up the pitch (e.g., the homepage's own pricing section contradicts the live, implemented plan system).

**Primary industry recommendation:** Industrial distributors & wholesalers (electrical, industrial components, packaging) in Delhi NCR — highest invoice frequency, largest recurring B2B customer base, and the segment the product's own UI copy is already built around.

**Secondary industry recommendation:** Small/medium B2B manufacturers selling on credit to dealers/distributors (auto components, electrical products, industrial equipment) — similar workflow, slightly lower invoice *volume* per customer but higher average invoice *value* and generally stronger willingness-to-pay once credit exposure per customer is large.

**Five biggest product gaps** (detail in Part 13): (1) no payment gateway / self-serve monetisation path; (2) email reminders aren't reliably deliverable to real customers yet (Resend sandbox limitation); (3) no WhatsApp sending despite it being central to the pitch; (4) four of five "Super Admin grantable" advanced features aren't actually enforced in the product; (5) the homepage's hardcoded pricing section contradicts the real, implemented FREE/STARTER/GROWTH/CUSTOM system.

**Ten most important next actions** are listed at the end of Part 14 and repeated in the closing summary.

---

## 2. Part 1 — Audit Method & Scope

This audit inspected, directly:

- **Full source tree** (166 files under `src/`): every public page, every `/dashboard` page, every API route, every `lib/` module.
- **Database schema** (`src/db/schema.ts`, Drizzle ORM / PostgreSQL on Neon) — all 24 tables, enums and relations.
- **Live production database** (read-only SQL via the Neon connection already configured for this project) — real row counts, and the company's own internal product-feature tracker (118 rows, used internally by the DuesPilot team itself to track implementation status — see Part 6).
- **Core business logic**: plan/subscription enforcement (`lib/subscription.ts`, `lib/plans.ts`), the Super Admin entitlement system (`lib/admin.ts`), authentication (`lib/auth.ts`), risk scoring (`lib/risk-score.ts`), the AI assistant (`api/ai/assistant/route.ts`, `lib/ai-gateway.ts`), the reminder engine (`lib/reminder-engine.ts`), CSV/Excel import, payment allocation logic, and reporting/insights generation.
- **Live site content**: homepage, About, Platform, Solutions, Resources, Pricing, Contact, and every dashboard module.

Nothing was changed. No destructive or write queries were run against the database; only `SELECT` statements were used.

**What could not be independently verified in this audit:** real customer satisfaction, conversion funnel performance, support load, or anything that requires live usage data beyond what a handful of test/demo organisations in the database can show. Where this document discusses customer reaction, willingness-to-pay or market response, it is explicitly marked 🟡 ASSUMPTION or 🔵 SOURCED from third-party research — never invented.

---

## 3. Part 2 — What DuesPilot Actually Is

### 3.1 In plain language

1. **What it is** — 🟢 A cloud (SaaS) dashboard that sits on top of a business's existing accounting process and gives their accounts/finance team one place to see every unpaid invoice, who owes what, how overdue it is, what was promised and when, and what's been done about it.
2. **Business category** — B2B vertical SaaS in the "Accounts Receivable / Credit-to-Cash management" category — the same category as CredFlow, Kapittx, Recordent and Growfin (🔵 SOURCED, Part 9), not the same category as Tally/Zoho/BUSY/Vyapar (general accounting/GST billing software).
3. **Specific problem solved** — the operational chaos of chasing B2B payments manually: invoices tracked across spreadsheets, follow-ups done ad hoc by phone/WhatsApp with no record, "promise to pay by Friday" that nobody checks on, partial payments that are hard to match back to specific invoices, and no fast way to produce an ageing report for management. 🟢 This is also, nearly verbatim, what the product's own homepage says it solves (`src/app/page.tsx`), and the actual database schema and workflows back it up — `follow_ups`, `payment_allocations`, dispute tracking, and ageing computation are all real, working tables and logic, not vaporware.
4. **Who needs it** — any B2B business that sells on credit terms to a recurring base of business customers and currently tracks that manually. In practice this is overwhelmingly MSME manufacturers, distributors, wholesalers and traders (🔵 SOURCED — this is also the exact customer base every direct competitor targets; see Part 9).
5. **Who pays** — the business owner or the person who owns the finance/accounts function (Owner, Finance Manager, or in a smaller business the owner themselves) — never the business's customers (DuesPilot's own customers are the sellers, not the buyers).
6. **Why they'd choose it over nothing** — because the realistic alternative is Excel plus memory plus phone calls, which doesn't scale past a handful of customers and produces no audit trail, no ageing visibility and no accountability for who-followed-up-when. 🟢 The product directly automates/replaces that specific pain (collections worklist, follow-up records, dispute log, risk scoring).
7. **Why not an accounting-software replacement** — 🟢 VERIFIED, explicitly, in the product's own FAQ and About page copy, and true of the actual feature set: there is no GST return filing, no ledger/journal entries, no chart of accounts, no payroll, no inventory. It is deliberately narrow and meant to sit *alongside* Tally/Zoho/BUSY, not replace them.
8. **SaaS, managed services, or hybrid** — 🟢 Hybrid by design and by code: the core product is subscription SaaS (FREE/STARTER/GROWTH/CUSTOM, enforced server-side), and a parallel "Managed Receivables Operations" service is marketed (`/managed-services`) as a human-assisted add-on. **Important finding:** the managed-services offering is, today, a marketing page with no supporting workflow in the product (no "service request" object, no SLA tracker, no dedicated ops queue in the database) — it would currently be delivered entirely outside the software, by people, using the same dashboard a normal customer uses. That's a legitimate way to start (Part 11), but it should not be oversold as a productized service yet.
9. **How revenue is generated today** — 🟢 VERIFIED: plan-based subscription revenue is the only modeled revenue stream (`organization_subscriptions`, `billing_invoices` tables), but **billing_invoices is empty in production** — there is no payment gateway integrated (no Razorpay/Stripe/Cashfree code anywhere in the repo), so every paid-plan organisation today got there by a Super Admin manually setting their plan after a conversation outside the app. This is a deliberate, honestly-documented interim state (the code comments say so directly), not a bug — but it means **DuesPilot currently has zero ability to collect money from a customer without a human doing it manually.**
10. **How it can scale** — 🟢 the architecture (multi-tenant via `organization_id` on every table, role-based access, a real Super Admin layer with audit logging, entitlement overrides, support-session impersonation) is built the way a multi-tenant SaaS platform should be built to scale to many organisations — this is a genuine strength. What doesn't yet scale is monetisation (point 9) and outbound communication reliability (point below on email/WhatsApp).

### 3.2 Evaluating the proposed positioning statement

> "DuesPilot is a receivables management and operations platform that helps Indian B2B businesses organise outstanding invoices, manage payment follow-ups, record payment commitments, track disputes, reconcile payments and gain visibility into receivables."

**Verdict: accurate, and conservative relative to what's built.** Every verb in that sentence maps to a real, working database table and UI workflow 🟢 VERIFIED: invoices (✅), follow-ups (✅), promise-to-pay (✅, on the `follow_ups.promise_to_pay_date` field), disputes (✅), payment reconciliation (✅, manual, not bank-fed), and ageing/visibility (✅, computed live, not hardcoded). The only thing the sentence doesn't claim — and shouldn't, because it isn't true — is automated collection or guaranteed recovery, and the product's own marketing copy is careful to say the same ("DuesPilot improves visibility and process discipline... It does not guarantee payment recovery").

One nuance 🟡 ASSUMPTION: "operations platform" slightly overstates where Managed Receivables Operations is today (see 3.1.8) — it reads as already a mature service line, when in the product it is currently an unproductized, marketing-only offer.

---

## 4. Part 3 — Industry Selection

### 4.1 What the product has already implicitly chosen

🟢 VERIFIED from the live site: the homepage, About page and "Who we serve" section already name, explicitly: manufacturers, industrial distributors, wholesale businesses, packaging companies, electrical suppliers, and auto component suppliers — geographically anchored to **Ghaziabad, Sahibabad, Noida, Greater Noida and the wider Delhi NCR region** (`src/app/about/page.tsx`). This matters: whoever wrote the marketing copy has already made an industry and geography bet. This section evaluates that bet independently rather than assuming it's correct, per your instruction not to just validate the existing idea.

### 4.2 Segment analysis

| Dimension | Industrial Distributors & Wholesalers | Small/Medium Manufacturers |
|---|---|---|
| Typical business model | Buy from manufacturers/importers in bulk, resell to a large base of smaller dealers/retailers/contractors on credit | Make a product, sell to a smaller number of dealers/distributors/OEMs on credit |
| How B2B sales happen | High transaction frequency, many small-to-medium invoices per customer per month | Lower frequency, often larger invoice value per transaction |
| Credit sales / terms | 🟡 ASSUMPTION (industry-typical, not independently surveyed for this doc): commonly 30–90 day terms, frequently extended informally beyond the stated term | Similar typical terms, but with more negotiating leverage concentrated in a few large buyers (dealers/OEMs) who can push terms further |
| Customer relationships | Large number of recurring buyer relationships (tens to hundreds), lower individual customer concentration risk | Smaller number of large buyer relationships — concentration risk is real: one or two big dealers can be a large share of receivables |
| Invoice & payment workflow | High volume, frequent partial payments against running accounts | Lower volume, but partial payments and disputes (quantity/quality/rate) more consequential per invoice |
| Outstanding payment problems | 🔵 SOURCED (see 4.4): broadly, Indian MSMEs face systemic payment delay — this is sector-wide, not unique to one segment | Same systemic delay, compounded by bigger absolute amounts stuck per overdue invoice |
| Existing accounting tools | 🔵 SOURCED: TallyPrime dominates desktop accounting for distributors/wholesalers (it was literally built with "wholesale and distribution" as a core use case — see Part 9); BUSY is also historically strong here | Tally and Zoho Books both common; larger manufacturers sometimes on ERP |
| Current receivables tracking | 🟡 ASSUMPTION: predominantly Excel + phone/WhatsApp + the accounting software's basic ledger view — none of the general accounting tools researched in Part 9 offer a dedicated follow-up/dispute/promise-to-pay workflow | Same pattern, often with an additional informal layer (sales team personally chasing dealers they have a relationship with) |
| Operational pain points | Too many accounts to track manually past a certain size; follow-up falls on whoever has time | Concentration risk is the headline pain — losing one big dealer's timely payment has an outsized cash-flow effect |
| Decision-maker | Usually the owner directly, or an accounts/finance head reporting to the owner, in an MSME-sized business | Usually the owner or a dedicated finance manager; larger manufacturers may have a CFO |
| Willingness-to-pay indicators | 🔵 SOURCED: CredFlow, Kapittx and Recordent all actively sell into this exact segment today and have real, paying customer bases (Recordent alone claims 100,000+ businesses — see Part 9), which is market evidence that *some* willingness to pay exists in this category | Same competitive evidence applies; Kapittx explicitly lists "manufacturing" among its core served sectors |
| Product adoption challenges | 🟡 ASSUMPTION: lower digital fluency among accounts staff in smaller distributor businesses; migration friction from "it's always been Excel" | Similar, with an added wrinkle — manufacturers' sales teams (not just accounts) are often the ones with the customer relationship, so adoption needs buy-in from two functions, not one |
| Sales cycle / acquisition difficulty | 🟡 ASSUMPTION: distributors are numerous and reachable via trade associations/directories — many small deals, lower average contract value, but volume is achievable | Fewer total prospects in a given geography, but each one is a bigger account once landed, and personal/referral selling matters more |

### 4.3 Scoring framework

Scored 1 (weak) – 5 (strong) using the criteria the task specified. These scores are 🟡 ASSUMPTION-based analytical judgment informed by the sourced competitor and MSME-payment-delay evidence in 4.4 and Part 9 — they are not derived from a DuesPilot-run survey, since none exists yet.

| Criterion | Industrial Distributors/Wholesalers | SME Manufacturers | Notes |
|---|---|---|---|
| Severity of receivables problem | 5 | 5 | Both face the same sector-wide delay problem (🔵 SOURCED, 4.4) |
| Frequency of invoice generation | 5 | 3 | Distributors invoice far more often per customer |
| Complexity of payment follow-ups | 4 | 4 | Both need structured, multi-touch follow-up; manufacturers add dispute complexity (quantity/quality) |
| Number of B2B customers (addressable base) | 5 | 3 | More distributor/wholesaler establishments exist than manufacturers in a given metro region |
| Need for reconciliation | 4 | 4 | Partial payments and running accounts are common to both |
| Existing software gap (vs. general accounting tools) | 5 | 5 | Neither Tally, Zoho, BUSY nor Vyapar offer a dedicated follow-up/dispute workflow (🔵 SOURCED, Part 9) |
| Willingness to pay | 3 | 4 | Manufacturers, with higher per-invoice value and more concentrated exposure, feel the pain of a single missed payment more acutely, which tends to raise willingness to pay for a tool that manages that risk |
| Ease of reaching decision-makers | 4 | 3 | Distributor/wholesaler owners are more reachable through trade bodies, markets and local associations; manufacturers can be more dispersed across industrial areas |
| Product-market fit (today's feature set) | 5 | 4 | The built feature set (follow-ups, ageing, risk scoring, dispute log) maps almost exactly onto high-frequency distributor workflows; manufacturers benefit equally but use a narrower slice (fewer, bigger invoices) |
| Long-term expansion opportunity | 4 | 4 | Both expand naturally into adjacent verticals (packaging, auto components, electrical) already named on the site |
| **Total (out of 50)** | **44** | **39** | |

### 4.4 Recommendation

- **A. Primary beachhead industry: Industrial distributors & wholesalers** (electrical equipment, industrial components/machinery, packaging materials), Delhi NCR first. 🟣 RECOMMENDATION. This is where invoice *frequency* is highest, where the "spreadsheet chaos" pain is most acute, and where the existing software gap (general accounting tools have no follow-up workflow) is most exploitable, because these businesses process the largest number of repetitive, similar-shaped transactions that a structured worklist is built to handle.
- **B. Secondary industry: SME manufacturers selling on credit to dealers/distributors** (auto components, electrical products, industrial equipment). 🟣 RECOMMENDATION. Not chosen "because it's related" by default — chosen because the segment has a *different* dominant pain (concentration risk on a handful of large buyers) that the same core features (credit limits, risk scoring, dispute tracking) solve in a genuinely different, complementary way, which is a legitimate reason to pursue both rather than just one.
- **C. Industries to avoid initially**: 🟣 RECOMMENDATION — anything consumer-facing or low-credit-volume (retail shops, D2C, services billed on short/immediate terms) and anything requiring heavy regulatory/compliance tooling the product doesn't have (NBFC-adjacent lending, large enterprise with ERP integration requirements DuesPilot doesn't yet support). Recordent's pivot toward a credit bureau/legal-notices model and CredFlow's move toward an NBFC license (🔵 SOURCED, Part 9) point toward where this category *can* drift if not disciplined — DuesPilot's own "what we are not" positioning (no lending, no collections agency) is a deliberate and sensible boundary to hold, not drift past.
- **D. Why not go broader immediately**: 🟣 RECOMMENDATION — the product's current feature depth (follow-ups, disputes, ageing, risk scoring) is general enough to work for any B2B credit-sales business, but the *go-to-market motion* (which trade bodies to approach, which pain to lead with in a demo, what case studies to build) needs focus. Spreading across many MSME subsegments at once dilutes referenceable proof points precisely when the company has none yet (zero paying customers acquired through self-serve, per 3.1.9).

---

## 5. Part 4 — Customer Personas & ICPs

### 5.1 ICP: Industrial Distributor / Wholesaler (primary)

- **Business size**: 🟡 ASSUMPTION, typical for this segment: ₹2–25 crore annual turnover.
- **Employee range**: 🟡 ASSUMPTION: 5–40 employees, with 1–3 people touching accounts/collections.
- **Business maturity**: established (5+ years trading), relationship-based customer base built over time.
- **B2B customer base**: 🟡 ASSUMPTION: 30–300+ recurring buyers (retailers, contractors, smaller dealers).
- **Invoice volume**: 🟡 ASSUMPTION: tens to hundreds of invoices per month.
- **Outstanding invoice situation**: 🔵 SOURCED (sector-wide, not firm-specific — see 4.4 citations): a meaningful share of receivables routinely aged past 60–90 days is common across Indian MSMEs in this category.
- **Current follow-up process**: 🟡 ASSUMPTION: phone calls and WhatsApp messages by whoever in accounts has time, with no shared record of what was promised or when.
- **Accounting software usage**: 🔵 SOURCED: most likely TallyPrime or BUSY (both historically strong with distributors/wholesalers — Part 9), occasionally Zoho Books.
- **Current operational setup**: 🟡 ASSUMPTION: Excel sheet(s) maintained alongside the accounting software's basic outstanding-balance view.
- **Pain points**: visibility across many accounts; no structured follow-up; reconciling partial payments against a running account; preparing a monthly ageing report for the owner.
- **Buying triggers**: 🟡 ASSUMPTION: a bad quarter where overdue receivables visibly hurt cash flow; hiring/losing the one person who "keeps it all in their head"; outgrowing what Excel can track.
- **Decision-maker**: the owner, or whoever the owner has delegated accounts to.
- **Influencers**: the firm's CA/accountant (often the one recommending or blocking new software), and the accounts staff who will actually use it daily.
- **Objections**: 🟡 ASSUMPTION: "we already use Tally for this," "our customers won't like being chased by software," price sensitivity, concern about yet another login/tool.
- **Budget**: 🟡 ASSUMPTION: likely comfortable at ₹1,000–3,000/month if ROI is demonstrable in reduced overdue days; resistant to a large onboarding fee without a trial period first.

### 5.2 ICP: SME Manufacturer (secondary)

- **Business size**: 🟡 ASSUMPTION: ₹5–50 crore turnover, often with a factory/production facility and a smaller, higher-value customer list than a distributor.
- **Employee range**: 🟡 ASSUMPTION: 20–150, with a defined finance function (not just "the owner and one accountant").
- **B2B customer base**: 🟡 ASSUMPTION: 10–80 dealers/OEM/distributor relationships, often concentrated (a handful account for the majority of revenue).
- **Pain points**: concentration risk; disputes (quantity/quality/rate) blocking payment; coordinating between sales (who owns the relationship) and accounts (who owns the collection).
- **Buying triggers**: 🟡 ASSUMPTION: a large customer's payment going significantly overdue and exposing how little visibility management had; preparing for a credit-line renewal or investor conversation and needing a credible receivables report.
- **Decision-maker**: Finance Manager or CFO where one exists; otherwise the owner.
- **Objections**: 🟡 ASSUMPTION: sales team resistance ("don't annoy my customer with automated reminders"), integration concerns with their ERP/Tally setup.

### 5.3 Persona cards

| Persona | Role in buying | Primary concern | Most likely to buy first? |
|---|---|---|---|
| Business Owner / Founder | Final decision-maker in most MSMEs | ROI, simplicity, "will this actually get used" | **Yes — most likely first buyer**, especially in the primary (distributor) ICP, where the owner is usually also the de facto finance head |
| Finance Manager | Day-to-day owner of the tool once bought; strong influencer | Reporting accuracy, reduces their own manual work | Often the champion who pushes the owner to buy, especially in the secondary (manufacturer) ICP |
| Accounts Receivable Manager | Primary daily user in larger setups | Workflow fit, doesn't want "yet another system" | Rarely the budget-holder, but a blocker if the tool doesn't fit how they already work |
| Accounts Executive | Hands-on user, lowest seniority | Simplicity, speed of data entry | Never the buyer; their adoption experience strongly shapes renewal |
| CFO (manufacturer segment only) | Where present, the real decision-maker | Credit risk visibility, board/investor-grade reporting | Second most likely buyer, specifically in larger manufacturer accounts |

🟣 RECOMMENDATION: the single highest-leverage persona to design the sales motion around is the **Owner/Founder of a distributor or small manufacturer**, because in the realistic target company size, that person is both the budget-holder and, functionally, the finance head. Selling to a CFO/Finance Manager becomes relevant only once DuesPilot starts moving upmarket toward the larger end of the manufacturer segment.

---

## 6. Part 5 — Industry Problem → Solution Matrix

| # | Problem | How it occurs | Current workaround | Business impact | DuesPilot feature | How it solves it | Expected improvement | How customer uses it | Exists today? |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Outstanding invoices spread across Excel sheets | Multiple staff keep their own tracking sheets; no single source of truth | Periodic manual reconciliation between sheets and the accounting ledger | Errors, duplicated/missed follow-ups, stale data | Invoice management + Excel/CSV import | Centralises invoices in one database, de-duplicates by invoice number + customer on import | Single source of truth from day one | Bulk-imports their backlog once, then enters new invoices going forward | 🟢 Fully implemented and verified |
| 2 | Finance teams manually calling customers | No system tells anyone *who* to call *today* | Ad hoc, memory-driven follow-up | Inconsistent collection effort, accounts fall through the cracks | Collections Worklist (`/dashboard/collections`) | Ranks every customer with money outstanding by a transparent, rule-based risk score, surfacing the riskiest accounts first | Structured daily call list instead of guesswork | Opens the worklist each morning, works down the risk-ranked list | 🟢 Fully implemented |
| 3 | Missed payment commitments | Customer says "I'll pay by Friday," nobody tracks it | Sticky notes / memory | Broken promises go unnoticed until the invoice is very overdue | Follow-ups with `promise_to_pay_date` + broken-promise detection in risk scoring and dashboard alerts | Flags a follow-up as overdue the moment its promised date passes, feeds it into the customer's risk score | Nothing silently falls through | Logs a promise-to-pay date when a customer commits; system flags it automatically if missed | 🟢 Fully implemented |
| 4 | Partial payments not properly allocated | A customer pays ₹40,000 against three open invoices with no stated split | Guesswork or applying it to the oldest invoice by default | Outstanding balance becomes unreliable | Payment allocation engine (`/dashboard/reconciliation`), with auto-allocate (oldest-first) and manual override | Explicitly allocates each rupee of a payment to specific invoices; recomputes each invoice's live status from its allocations | Outstanding balance is always mathematically correct | Records a payment, allocates it (or lets the system auto-allocate), sees updated balances instantly | 🟢 Fully implemented |
| 5 | Disputed invoices without ownership | A quantity/rate/quality dispute stalls payment with no one clearly responsible | Verbal understanding, no documentation | Payment stays stuck indefinitely, no audit trail if it escalates | Dispute Management (`/dashboard/disputes`) | Logs category, description, assigned owner, next-action date and resolution notes against the specific invoice | Clear accountability and a resolvable, documented trail | Creates a dispute against an invoice, assigns it, tracks status to resolution | 🟢 Fully implemented |
| 6 | No visibility into overdue ageing | No one can answer "how much is more than 60 days overdue?" without manual work | A monthly Excel pivot table, built by hand | Slow, error-prone management reporting | Ageing buckets (Not Due / 0-15 / 16-30 / 31-60 / 60+) on Reports page | Computed live from invoice + allocation data, not a stored/stale field | Instant, always-current ageing view | Opens Reports, sees the ageing chart update in real time as data changes | 🟢 Fully implemented |
| 7 | Multiple employees following up with the same customer | No shared record of who already called today | Duplicate effort, or the opposite — nobody calls, assuming someone else did | Wasted effort, customer annoyance, dropped accounts | Follow-up assignment (`assignedToId`) + activity timeline on Customer 360 | One shared, assignable follow-up record per customer/invoice, with a full activity log everyone can see | Clear single owner per follow-up at any time | Assigns a follow-up to a specific team member; anyone can see the shared history | 🟢 Fully implemented |
| 8 | Management can't identify high-risk customers | No systematic way to combine payment history, overdue age and broken promises into a single signal | Gut feel, or "the one who shouts loudest gets chased first" | Risk gets managed reactively, not proactively | Rule-based risk score (0–100, LOW/MEDIUM/HIGH), with a visible breakdown of every input | Deterministic scoring across 5 weighted factors (late-payment ratio, overdue age, overdue count, broken promises, credit-limit utilisation) | Risk-ranked view across the whole customer base, not just the loudest account | Sees each customer's risk tier and score breakdown on their profile and in the worklist | 🟢 Fully implemented — **important nuance: this is a transparent rule-based score, not machine-learning "AI."** The product is honest about this distinction in its own code comments, and the Super Admin feature tracker correctly keeps true AI prioritisation in "Planned." |
| 9 | Delayed payment reconciliation | Matching bank credits to specific invoices takes manual effort | Manual matching against bank statement lines | Slow close, stale outstanding figures | Manual payment recording + allocation (not bank-fed) | Records full/partial payments against invoices with method, reference number and notes | Faster manual reconciliation than spreadsheet matching, though still a manual step | Enters each payment as it's received (not an automatic bank feed) | 🟡 **Partially implemented** — recording and allocation are real; there is no live bank-feed/auto-matching, and the product says so explicitly in its own UI copy ("DuesPilot does not automatically access or match live bank transactions") |
| 10 | No consolidated customer payment history | Payment history scattered across bank statements, emails, memory | Rebuilt from scratch each time it's needed | Slow, inconsistent answers to "what's this customer's track record?" | Customer 360 profile with unified activity timeline (invoices, payments, follow-ups, disputes, notes, calls) | Single page per customer merging every record type into one chronological timeline | Instant answer to "what's the full history with this account?" | Opens a customer's profile, sees everything in one place | 🟢 Fully implemented and verified — this is one of the most complete modules in the product |
| 11 | Difficulty preparing weekly receivables reports | Manually compiling KPIs, ageing and risk breakdowns takes hours | A manually built spreadsheet/deck once a week or month | Slow, and often skipped under time pressure | Reports page: KPIs, ageing, risk distribution, concentration analysis, auto-generated alerts and recommendations, CSV export | Computes everything live from real records; CSV export for anything that needs to leave the app | Minutes instead of hours to produce a management report | Opens Reports, picks a date range, exports CSV if needed | 🟢 Fully implemented |

**Honesty note required by the brief:** DuesPilot does not, anywhere in its code or copy, claim to guarantee payment recovery. The product's own homepage explicitly disclaims this ("DuesPilot improves visibility and process discipline around receivables. It does not guarantee payment recovery or a specific improvement in cash flow"), and this document does not make that claim either.

---

## 7. Part 6 — Complete Feature Inventory

This section merges two independent sources: (a) direct code/database inspection by this audit, and (b) 🟢 VERIFIED: the company's *own* internal "Product Improvement & Gap Analysis" tracker, a real, live-populated database table (`product_features`, 118 rows) used internally by the DuesPilot team itself, visible only to platform admins at `/admin/feature-tracker`. Where the two sources disagree, both are shown — this itself is a finding (see callouts).

Classification key: ① Fully implemented & verified · ② Partially implemented · ③ UI only/prototype · ④ Planned, not implemented · ⑤ Not available · ⑥ Unable to verify.

### 7.A Dashboard & Receivables Overview
**Status: ①.** Total outstanding, overdue, ageing summary, recent activity (now collapsed by default), onboarding checklist. All computed live from real invoice/payment data — 🟢 verified no hardcoded totals anywhere in the reports/dashboard code.

### 7.B Invoice Management
**Status: ①.** Full CRUD, status computed live from allocations (not a stale stored field), attachments (stored in Vercel Blob), cancellation with reason. Target user: Accounts Executive/Finance Manager. Problem solved: #1, #6 in Part 5.

### 7.C Excel/CSV Upload
**Status: ①.** Real, with per-row validation, duplicate detection (within-file and against DB), automatic customer creation when a new customer appears in the file, and plan-limit enforcement mid-import (skips rows that would exceed the plan, rather than failing the whole batch). Capped at 5,000 rows/import. This is a genuinely strong, well-built feature.

### 7.D Customer Management
**Status: ①.** Full customer master: code, GSTIN, billing address, industry, payment terms, credit limit, notes.

### 7.E Customer 360 Profile
**Status: ①.** The single best-built module in the product: unified activity timeline across invoices/payments/follow-ups/disputes/notes/calls, risk score breakdown, "send reminder now" action, record-payment modal, edit, notes and call logging. Dependency: none beyond core data.

### 7.F Payment Recording
**Status: ①.** Full and partial payment recording with method (NEFT/RTGS/IMPS/UPI/CHEQUE/OTHER), reference number, notes.

### 7.G Partial Payment Allocation
**Status: ①.** Real allocation engine with auto-allocate (oldest-invoice-first) and manual override; unallocated remainder is tracked and allocable later, never silently lost.

### 7.H Payment Reconciliation
**Status: ②.** The recording/allocation half is real; there is **no live bank-feed or automatic transaction matching** — the product is explicit about this limitation in its own UI. "Reconciliation" here means structured manual matching, which is a real improvement over spreadsheets but should not be marketed as automatic.

### 7.I Follow-up Management
**Status: ①.** Status workflow (Pending → Scheduled → Contacted → Promise to Pay → Awaiting Payment → Disputed → Resolved/Escalated), channel (Email/WhatsApp/Phone Call/SMS — see caveat below), priority, assignment, notes.

### 7.J Promise-to-Pay Tracking
**Status: ①** for recording and flagging broken promises in risk scoring/alerts. **Status: ④** for a dedicated "promise fulfilment rate" metric — flagged `PLANNED` in the company's own tracker.

### 7.K Dispute Management
**Status: ①.** Category (Quantity/Quality/Rate/Billing/Damage/Delivery/Other), status workflow, assignment, resolution notes, document-attachment metadata (the underlying file storage for dispute attachments is metadata-only per the schema's own comment — a smaller gap than invoice attachments, which do have real file storage).

### 7.L Receivables Ageing
**Status: ①.** Five-bucket ageing (Not Due, 0-15, 16-30, 31-60, 60+), computed live.

### 7.M Reports & Analytics
**Status: ①** for KPIs, ageing, status breakdown, risk distribution, customer concentration, rule-based alerts/recommendations, CSV export, and a date-range activity report.
**Status: ②** for "Advanced Analytics" (customer concentration/risk-distribution) specifically — this is the *only* one of five Super-Admin-grantable "advanced" features that is actually gated and enforced in the product (Growth/Custom plans or an active grant). See 7.R for the other four.

### 7.N AI Insights
**Status: ①,** with an important accuracy correction to make publicly: DuesPilot's "AI" is two different things, and the product itself is honest about the difference in code comments, but this distinction is **not currently explained to customers** anywhere in the marketing copy:
  1. **Risk scoring** (used in the worklist, customer profiles, dashboard) is a transparent, deterministic, rule-based formula — not machine learning, not generative AI.
  2. **The "Ask AI" assistant** (Starter: 50 questions/month, Growth: 500/month) is genuine generative AI — it calls Claude Haiku via Vercel's AI Gateway, grounded strictly in that organisation's own real data (customers with dues, pending follow-ups) fetched fresh for every question, with an explicit system-prompt instruction never to invent a customer, amount or date. This is a well-built, honest implementation of grounded AI — a real differentiator worth naming explicitly in marketing, rather than lumping both under a generic "AI-powered" label the way several competitors do (Part 9).

### 7.O Team Management
**Status: ①** for roles (Owner/Admin/Finance Manager/Accounts Executive/Read-Only) and permission enforcement (`requireRole`, checked on essentially every write route).
**Status: ②** for the invite flow specifically: there is no email-based invite — a new teammate's account is created immediately with a temporary password shown once to the inviter, who must share it out of band. This works, but isn't what "Invite User" implies, and will not scale past a handful of hires per organisation.

### 7.P Customer Portal
**Status: ④.** Not built. Flagged `PLANNED` in the company's own tracker, with an unusually candid internal note: *"Direct gap vs. Growfin, Maxyfi and Recordent, all of whom lead with a buyer-facing portal."* This is the company's own internal assessment, not this audit's opinion, and it's worth taking seriously (see Part 13).

### 7.Q Subscription & Billing
**Status: ①** for the plan/limit/entitlement *enforcement* system itself — this is genuinely well-built: limits recompute live from real usage, a Super Admin's temporary grant is always additive and never edits the purchased plan, and the whole system has been tested end-to-end against production.
**Status: ⑤** for self-serve payment collection — there is no payment gateway. An organisation can only reach a paid plan key via a platform admin manually changing it. This is the single most consequential gap in the whole product for the purpose of actually running it as a business (see Part 13).
**Important internal-documentation finding:** the company's own feature tracker currently lists *"Billing / subscription management"* as **`PLANNED`, CRITICAL priority**, with the note *"Every signup currently gets full access forever — required before monetising at scale."* 🟢 VERIFIED this note is **stale** — the actual, live, enforced plan/limit system described above was built and deployed in a prior work session and is confirmed working in production. The company's own internal roadmap tracker has not been updated to reflect it. This is a real, low-cost-to-fix finding: **someone making a roadmap decision from that tracker today would wrongly conclude the billing/limits system doesn't exist.**

### 7.R Temporary Feature Access & Usage Overrides (Super Admin)
**Status: ①** for the whole grant/expiry/audit mechanism — fully built, tested end-to-end, including the expiry sweep and audit trail.
**Honest gap, already disclosed in the product's own design**: of the five individually grantable "features" (Advanced Analytics, Advanced Reports, Customer Intelligence, Follow-up Automation, Advanced Invoice Management), **only Advanced Analytics is actually wired to gate real product behaviour.** The other four can be granted, tracked, expired and audited correctly, but granting them changes nothing in the product today. The code explicitly marks this with an `enforced: false` flag rather than hiding it — a genuinely good practice — but it does mean a Super Admin could today sell/grant "Follow-up Automation" to a customer and it would do nothing.

### 7.S Notifications & Integrations
**Status: ②** for email: real, working code path via Resend, but — 🟢 VERIFIED, and explicitly documented in the code's own comments — until a custom sending domain is verified with Resend, the shared sandbox sender can only deliver to the single email address the Resend account itself is registered to. **In its current state, DuesPilot cannot reliably email a real customer.** Every attempt to a real address is logged as `FAILED` (visibly, in `/dashboard/reminders` — not hidden), which is honest, but doesn't change the fact that the core "automated reminder" promise on the homepage isn't fully deliverable yet.
**Status: ⑤** for WhatsApp sending: despite WhatsApp being named repeatedly in marketing copy ("Payment Reminder Management... Schedule approved email and WhatsApp reminders"), there is **no WhatsApp Business API integration anywhere in the code.** The only WhatsApp-related code is (a) a static `wa.me` link on the demo-request form, and (b) `WHATSAPP` as a selectable "channel" label on a manually-logged follow-up — i.e., a human can *record* that they messaged a customer on WhatsApp, but DuesPilot cannot *send* a WhatsApp message. The company's own feature tracker correctly lists "WhatsApp Business API" as `PLANNED`.
**Status: ⑤** for SMS, Tally integration, Zoho Books integration, bank-statement import, and payment-gateway integration — all correctly listed `PLANNED` in the internal tracker and confirmed absent in code.
**Status: ①** for Google OAuth login/signup and demo-request lead capture.

---

## 8. Part 7 — Feature Prioritisation Roadmap

### Phase 1 — Essential MVP (what's needed to credibly sell to the primary ICP today)

| Feature | Why it matters | Problem solved | Industry benefit | Priority | Dependencies |
|---|---|---|---|---|---|
| Verified email sending domain | Without this, "automated reminders" is not a true claim | Core promise of the product | Both | 🔴 Critical | Resend domain verification — this is a config/ops task, not a build task, and should be the single fastest fix available |
| Payment gateway (Razorpay/Cashfree) for self-serve upgrade | Removes the "a human must manually flip your plan" bottleneck that blocks any real monetisation at scale | Lets the business actually collect subscription revenue | Both | 🔴 Critical | Payment provider account + webhook handling into existing `billing_invoices`/`organization_subscriptions` tables (schema is already built for this) |
| Reconcile marketing copy with implemented plans | The homepage's own pricing section (₹3,999/₹7,999/₹14,999, "Starter/Growth/Business") does not match the real, live PLAN_CATALOG (Free/₹999 Starter/₹2,499 Growth/Custom) shown on the actual `/pricing` page | Internal consistency, avoids customer confusion/distrust at the worst possible moment (checkout) | Both | 🔴 Critical | Pure content fix — no engineering risk |
| Update internal feature tracker to reflect the real billing system | A stale internal roadmap tool actively misleads whoever uses it for planning | Prevents wasted re-engineering effort on something already built | Internal | 🟠 High | None — a data update |
| Fix the "Invite User" flow to send a real email invite once domain is verified | Current temp-password-shown-once flow doesn't scale past a couple of hires | Team adoption at the secondary (manufacturer) ICP, which has more staff | Both | 🟠 High | Depends on verified email domain |

### Phase 2 — Differentiation (what makes DuesPilot better than "just use Tally/Excel")

| Feature | Why it matters | Problem solved | Industry benefit | Priority | Dependencies |
|---|---|---|---|---|---|
| WhatsApp Business API sending | Named in marketing, expected by the target customer (🔵 SOURCED: Recordent already ships this — Part 9), and the channel Indian MSMEs actually prefer for informal communication | Automated follow-up on the channel customers actually respond to | Both, especially distributors (high-volume, low-formality relationships) | 🟠 High | WhatsApp Business API approval/provider (e.g. via Gupshup/Twilio), template approval process |
| Enforce the 4 currently-unenforced "advanced" feature gates | Right now they can be sold/granted but do nothing | Protects plan-tier value proposition; prevents a future customer complaint of "I paid for this and nothing changed" | Both | 🟠 High | Each is a scoped, already-identified engineering task |
| DSO (Days Sales Outstanding) and Collection Rate as headline KPIs | The company's own tracker flags these as conspicuously absent for this category of product | Credibility with Finance Manager/CFO personas who expect standard AR KPIs | Manufacturer segment especially | 🟠 High | Pure computation from existing data — no new data model needed |
| TallyPrime integration (at minimum, one-way export/import) | 🔵 SOURCED: TallyPrime is the dominant incumbent in exactly this customer base; "works alongside Tally" is currently only true via manual Excel export | Removes the single biggest adoption objection ("I already have this in Tally") | Both, more so distributors | 🟠 High | Tally's own connector/XML API; non-trivial but well-precedented (CredFlow already does this — Part 9) |
| Buyer-facing portal (even a minimal, read-only version: "see your own invoices/statement") | The company's own internal tracker flags this as a direct, named gap vs. Growfin/Maxyfi/Recordent | Reduces "why is my customer calling me to ask what they owe" friction and gives DuesPilot's customer something to point their own buyers to | Both | 🟡 Medium | New auth surface (buyer login), new routes — meaningfully larger build than most Phase 2 items |

### Phase 3 — Scale (advanced AI, automation, integrations, enterprise workflows, new verticals)

| Feature | Why it matters | Problem solved | Industry benefit | Priority | Dependencies |
|---|---|---|---|---|---|
| Real customer-communication-behaviour AI (not just grounded Q&A) — e.g. automated follow-up suggestions, smart reminder timing | Natural evolution of the existing, honestly-built "Ask AI" assistant | Reduces manual judgment calls on when/how to follow up | Both | 🟢 Low (for now) | Needs enough real usage data first to be meaningfully better than rule-based scoring |
| Bank-statement import / auto-matching | Removes the last fully-manual step in reconciliation | Faster close | Both | 🟡 Medium | Bank statement parsing + a matching algorithm; genuinely harder than it sounds given free-text bank narrations |
| Zoho Books / BUSY integrations | Expands addressable market beyond Tally-only shops | Reduces integration objection for non-Tally users | Both | 🟡 Medium | Each platform's own API |
| Credit bureau / shared payment-registry feature | This is explicitly where Recordent has gone (Credit Registry, legal notices) — a real differentiator *if* DuesPilot wants to go there | Credit risk visibility beyond one's own ledger | Both, but raises real legal/data-sharing questions | 🟢 Low, and genuinely optional | 🟣 RECOMMENDATION: approach cautiously — this is also exactly the kind of feature that pulls a product toward the "credit bureau/collections agency" territory DuesPilot's own positioning explicitly disclaims. Worth a deliberate strategic choice, not a default roadmap item. |
| Additional industry modules (packaging, auto components as named verticals with tailored copy/workflow) | Natural expansion once the primary/secondary segments are proven | Market expansion | New segments | 🟢 Low until Phase 1–2 are solid | Mostly content/positioning, not engineering |

🟣 RECOMMENDATION — **what should not be built yet**: a customer-self-service payment/collection feature (DuesPilot explicitly does not process payments — building toward that would contradict the product's own stated boundary and introduce real regulatory exposure); a full accounting/ledger module (duplicates Tally/Zoho/BUSY and dilutes the "works alongside" positioning that differentiates DuesPilot from them); and a credit-bureau/legal-notices feature before the core product has paying customers to justify the legal/compliance investment it would require.

---

## 9. Part 8 — Business Model & Revenue

### 9.1 Revenue streams, evaluated

| Stream | Status | Assessment |
|---|---|---|
| Free subscription | 🟢 Implemented, enforced (10 customers / 10 invoices, no AI) | Correctly a real limit, not a soft/marketing-only cap — verified server-side enforcement, including inside the CSV import path |
| Starter (₹999/mo) | 🟢 Implemented, enforced (50/50, 50 AI questions/month) | Matches the live `/pricing` page exactly |
| Growth (₹2,499/mo) | 🟢 Implemented, enforced (100/100, 500 AI questions/month, Advanced Analytics) | Matches live pricing; Advanced Analytics is the one genuinely enforced "advanced" feature |
| Custom/Enterprise | 🟢 Implemented (negotiated limits stored per-org) | Sales-assisted only (Contact Sales), no self-serve path — appropriate for this tier |
| Onboarding charges | 🟡 Mentioned on homepage only (₹5,000–₹15,000), **not implemented anywhere in the billing system** | Pure marketing-copy promise today; `billing_invoices` table has no concept of a one-time onboarding charge distinct from a subscription |
| Managed receivables operations services | 🟡 Marketing page only, no supporting workflow/ops tooling in the product (Part 3.1.8, Part 11) | Would currently be delivered manually outside the software |
| Additional services | Not modeled | — |

### 9.2 Evaluating the proposed pricing structure (FREE/STARTER/GROWTH/CUSTOM as described in the task)

The pricing structure given in the task brief (Free: 10/10 no AI; Starter: 50/50 limited AI; Growth: 100/100 full AI; Custom: negotiated) is **not a hypothetical to evaluate — it is 🟢 VERIFIED to already be exactly what's implemented and live**, including the specific AI allowances (Starter 50/month, Growth 500/month). This is worth noting explicitly: whoever wrote this task brief was describing the real, shipped system accurately.

**Feasibility assessment:**
- 🟡 ASSUMPTION: at ₹999–2,499/month, the pricing is positioned below Zoho Books' Standard tier (🔵 SOURCED: ₹749/month entry, rising to ₹7,999/month at the top) and far below enterprise AR platforms (Growfin, Kapittx — both "contact us" custom pricing, implying four-figure-USD/month deals). This is sensible for an MSME-first motion: cheap enough to be an easy "try it" decision for a ₹2–25 crore turnover business, without competing on price against Vyapar's free tier (which serves a different, lower-sophistication need).
- **AI cost risk** 🟡 ASSUMPTION: the AI assistant calls Claude Haiku via Vercel AI Gateway per question, metered per organisation per month. At Growth's 500 questions/month ceiling, this is a real, variable cost that scales with usage — worth modeling against the ₹2,499/month price point to confirm margin, especially if "fair use" in practice gets used harder than the catalog implies. This document does not have DuesPilot's actual AI Gateway cost-per-call, so this is flagged for validation rather than estimated.
- **Operational cost of onboarding**: 🟡 ASSUMPTION — because CSV/Excel import is self-serve and well-built, onboarding cost should be lower than a typical "white-glove" SaaS rollout, *provided* the target customer can self-serve the import. In practice, 🟡 ASSUMPTION, many target customers in this segment will need hands-on help extracting clean data from Tally/BUSY in the first place — this is real, human onboarding cost not currently reflected in any pricing tier.
- **Support workload**: 🟡 ASSUMPTION — "Standard support" is promised on every paid tier including Free; at near-zero current paying volume this is untested, but the lack of any ticketing/support-case object in the database (only `admin_audit_logs` and a manual "support session" for impersonation-based debugging) means there is currently no structured way to track support load if volume grows.
- **Does the app implement these rules?** 🟢 Yes, confirmed server-side, not just in the UI — this was independently tested end-to-end in a prior audit of this codebase (limit enforcement, AI gating, plan-change audit trail all verified against production).

🟣 RECOMMENDATION: these prices should be treated as a reasonable **starting hypothesis**, not validated market willingness-to-pay — there is, as of this audit, no evidence of a single customer who has actually paid DuesPilot money for a subscription through any channel. The first real pricing validation will come from the first 5–10 real sales conversations (Part 12), not from this document.

---

## 10. Part 9 — Competitor Landscape

### 10.1 Direct competitors (AR/collections-focused — same category as DuesPilot)

| Company | Target market | Notable features | Pricing | Differentiator vs. DuesPilot |
|---|---|---|---|---|
| **CredFlow** 🔵 | Indian SMEs, strong Tally-integration angle | Real-time Tally ERP sync, automated reminders, cash flow/receivables/payables management, aging summary | 🔵 From ~₹4,999/year (Tally Lite plan) | 🔵 SOURCED: secured $3.7M pre-Series B funding and **received an NBFC license on Dec 10, 2025** for "CredFlow Finance" — i.e., CredFlow is actively moving *into* lending, which is precisely the line DuesPilot's own positioning draws against itself. DuesPilot's real Tally gap (Part 7.S/8) is CredFlow's single strongest asset. |
| **Kapittx** 🔵 | Mid-market/enterprise, India (Pune) and international, manufacturing/services/tech/transportation | AI-based AR automation (invoice presentation → follow-up → collection → reconciliation), AI-driven cash application, ERP integrations | 🔵 Custom/quote-based, no public pricing | Positioned more enterprise/AI-forward than DuesPilot; explicitly serves manufacturing as a named sector, directly overlapping DuesPilot's secondary ICP |
| **Recordent** 🔵 | India-wide, "manufacturers, traders and service providers," claims 100,000+ businesses, 37,000+ users, 8 lakh+ invoices (🔵 self-reported by Recordent, not independently audited) | Buyer dashboards, payment reminders (incl. WhatsApp since 2023), dispute management, **Credit Registry** (non-banking payment-behaviour reporting/bureau), legal notices to defaulters, Equifax-powered credit reports | 🔵 Gold/Platinum/Diamond tiers (pricing not public) | Has gone furthest toward "credit bureau + legal enforcement," well beyond DuesPilot's declared scope. Already has WhatsApp reminders live — a capability DuesPilot markets but hasn't built. |
| **Growfin** 🔵 | Mid-market to enterprise B2B/SaaS globally, positions as "the world's first Finance CRM" | Cross-functional (finance/sales/CS) collaboration, agentic AI collections workflows, predictive analytics | 🔵 Custom pricing, "contact us" (G2: 4.5/5, 68-70 reviews) | Enterprise-grade, global, not India/MSME-specific — unlikely to compete directly for DuesPilot's Delhi NCR MSME segment, but sets the "agentic AI AR" bar DuesPilot's roadmap should be aware of |

### 10.2 Indirect competitors (general accounting/billing software — adjacent, not the same category)

| Company | Target market | Receivables-relevant features | Pricing | Why it's not a direct substitute for DuesPilot |
|---|---|---|---|---|
| **Zoho Books** 🔵 | SMBs broadly, India + global | Full accounting suite incl. bank reconciliation, automate payment reminders, GST compliance | 🔵 ₹0 (Free, <₹50L turnover) up to ₹7,999/month (Ultimate) | Full double-entry accounting, not a dedicated collections workflow — it's a bookkeeping product with a reminders feature bolted on, not a follow-up/dispute/risk system |
| **TallyPrime** 🔵 | The dominant Indian MSME accounting/inventory incumbent | Receivables/payables tracking, "send professional-looking reminder letters," credit & cashflow management module | 🔵 Perpetual license, e.g. ₹27,000 (~₹2,025/month effective) at the commonly-advertised tier, plus add-ons | This is the entrenched incumbent DuesPilot is explicitly designed to sit *alongside*, not replace — and the biggest single adoption lever (a real two-way Tally integration) is still only `PLANNED` |
| **BUSY** 🔵 | Long-established in wholesale/distribution/trading — the exact primary ICP | GST billing, inventory, accounts receivable tracking | 🔵 From roughly ₹4,999–₹9,999+/year depending on edition | Same incumbent dynamic as Tally; BUSY is specifically strong with wholesalers/distributors, reinforcing why this segment is a good beachhead *and* why a BUSY data-import path matters |
| **Vyapar** 🔵 | Micro/small businesses, strongly mobile-first | Free mobile billing/GST app, 1.5 crore+ claimed users (🔵 self-reported), invoice sharing via WhatsApp | 🔵 Free mobile tier; paid desktop from ~₹699–₹4,399/year | Serves a *smaller*, less sophisticated end of the market than DuesPilot's ICP — more a "replace a paper bill book" tool than a receivables-operations tool; low direct overlap |
| **Refrens** 🔵 | Freelancers, consultants, SMEs, India-wide (3 lakh+ claimed businesses) | GST invoicing, e-invoicing/IRN, AI features (FREYA, WhatsApp AI, MCP for Claude/ChatGPT) | 🔵 Free tier; premium ₹2,500/user/year | Invoicing/billing-first product with newer AI add-ons; not built around a structured collections/dispute/risk workflow the way DuesPilot is |

### 10.3 Where DuesPilot can differentiate

🟣 RECOMMENDATION, grounded in the above:
1. **Transparent, explainable risk scoring** — several competitors market "AI" broadly; DuesPilot can credibly and specifically say *why* a customer is high-risk (five named, visible factors), which is a trust advantage worth marketing explicitly rather than burying in a tooltip.
2. **Explicit "we are not a lender, not a collections agency, not a bureau" stance** — as CredFlow moves toward an NBFC license and Recordent toward a credit-bureau/legal-notices model, DuesPilot staying a pure operations/visibility tool is a genuine, defensible, differently-trusted position for a business owner who doesn't want their vendor relationship with a software company to turn adversarial toward their own customers.
3. **Grounded, honest AI assistant** — the "Ask AI" implementation's explicit "never invent a customer, amount or date" instruction and live-data grounding is a stronger trust story than most competitors' marketing-led "AI-powered" claims, *if DuesPilot starts explaining it this way to customers.*
4. **Price point and simplicity** — sitting below Zoho Books' paid tiers and well below Kapittx/Growfin's enterprise pricing, for a workflow neither of those really offers at this price.

Where DuesPilot currently loses, honestly: **Tally integration** (CredFlow has it, DuesPilot doesn't), **WhatsApp sending** (Recordent has it live, DuesPilot doesn't), and **buyer-facing portal** (Growfin/Recordent have it, DuesPilot's own internal tracker admits the gap).

---

## 11. Part 10 — Customer Journey

1. **Discovery** — 🟡 ASSUMPTION: trade association, referral, or paid/organic search; `/contact` demo-request form is the only lead-capture mechanism verified in code (`demo_requests` table — 1 real row in production as of this audit).
2. **Registration** — 🟢 real self-serve signup (email/password or Google OAuth), immediately creates an organisation.
3. **Automatic Free plan** — 🟢 verified: every new signup gets `FREE` plan key by default, enforced immediately.
4. **Onboarding** — 🟢 an onboarding checklist component exists on the dashboard; org name/phone captured in Settings.
5. **Adds customers** — 🟢 manually, or in bulk via the invoice import flow's customer auto-creation.
6. **Uploads invoices** — 🟢 manual entry or CSV/Excel bulk import (5,000-row cap, plan-limit-aware).
7. **Tracks receivables** — 🟢 dashboard + Reports ageing/KPIs.
8. **Identifies upcoming/overdue payments** — 🟢 ageing buckets, collections worklist.
9. **Plans follow-ups** — 🟢 follow-up records with channel, priority, assignment.
10. **Records responses/commitments** — 🟢 promise-to-pay date, next action, notes, call logs.
11. **Records full/partial payments** — 🟢 as above.
12. **Reconciles invoice balances** — 🟢 manual allocation, auto-recomputed status.
13. **Manages disputes** — 🟢 full workflow.
14. **Reviews analytics** — 🟢 Reports page.
15. **Reaches plan limits** — 🟢 a real, tested `LimitExceededError` surfaces clearly in the UI (`LimitReachedModal`), pointing to `/dashboard/billing`.
16. **Upgrades or requests Custom** — 🟡 **Partial**: downgrading or moving within Free/Starter/Growth is described as instant from the dashboard per the pricing FAQ copy, but there is no payment gateway, so any *paid* upgrade in practice still requires a human (platform admin) to action it — the self-serve promise on the pricing page is **not yet fully true** for any plan that costs money.

**How this journey differs by segment** 🟡 ASSUMPTION: a distributor is more likely to arrive already overwhelmed (hundreds of invoices) and get most of its value from bulk import + the collections worklist on day one; a manufacturer is more likely to arrive triggered by one bad account and get its first value from a single customer's Customer 360 + dispute log, with ageing/worklist value growing in as more accounts are added.

---

## 12. Part 11 — Managed Receivables Operations

### 12.1 What it would do (as marketed)
Data organisation, invoice ageing review, follow-up planning, sending *approved* reminders, tracking responses, recording promise-to-pay, assisting with payment-update entry and reconciliation, documenting disputes, and weekly/monthly reporting.

### 12.2 What DuesPilot explicitly does **not** do
🟢 Already correctly and explicitly stated in the product's own copy, and consistent with everything found in the codebase: DuesPilot does not lend money, does not hold customer funds, does not process payments, does not guarantee payment recovery, and does not make commercial or credit decisions on a client's behalf. This document reaffirms all five boundaries, because they are also what differentiates DuesPilot from where CredFlow (NBFC license) and Recordent (credit bureau + legal notices) have moved.

### 12.3 Current state vs. the pitch
🟡 ASSUMPTION / 🟢 VERIFIED combined finding: as of this audit, "Managed Receivables Operations" has **no dedicated operational tooling** — no service-request object, no SLA/turnaround tracker, no internal ops queue distinct from the Super Admin's general tools. A managed-service engagement today would mean DuesPilot staff logging into the *same* dashboard a self-serve customer uses (or, more realistically, using a support-session impersonation to act inside the customer's org) and manually doing the same tasks a customer would do themselves. This is a perfectly reasonable **way to start** a services line (prove the service manually before building tooling for it), but it should be sold and resourced as a hands-on, people-heavy service today — not quoted as if it runs on dedicated software.

### 12.4 Regulatory, privacy and communication considerations needing professional review
🟣 RECOMMENDATION — flagged for legal/compliance review, not resolved here: (1) sending payment reminders *on a customer's behalf* to that customer's own buyers raises questions about what counts as a permitted commercial communication under India's consent/DND and WhatsApp Business Policy rules once WhatsApp sending is built; (2) any future credit-registry-style feature would raise data-sharing and consent questions across tenants; (3) data retention and access-control commitments made in the Privacy Policy should be checked against what Super Admin "support session" impersonation actually allows (which is broad, by design, for legitimate support purposes) to ensure the two don't contradict each other; (4) if "legal notices to defaulters" (the Recordent model) is ever considered, that is a materially different regulatory posture requiring dedicated legal review before any code is written.

---

## 13. Part 12 — Go-to-Market Strategy (First 90 Days)

🟣 This entire section is a strategic recommendation, built from the audit above — not a report of anything already executed.

### 13.1 Identifying potential businesses
- **Trade associations and industry bodies** specific to the primary ICP in Delhi NCR: electrical traders' associations, industrial area manufacturers' associations (Ghaziabad/Sahibabad/Noida/Greater Noida industrial estates specifically, since the product already names them), local chambers of commerce.
- **Business directories**: IndiaMART and TradeIndia seller listings filtered by category (electrical equipment distributors, industrial components, packaging materials) and Delhi NCR location, as a prospecting list source — not a selling channel.
- **LinkedIn prospecting**: search for "Owner," "Director," "Finance Manager," or "Accounts Manager" at companies tagged with distribution/wholesale/manufacturing in Delhi NCR; a GST-registration-based company list purchased from a data vendor is a 🟡 ASSUMPTION-level option worth evaluating for cost/quality.
- **Referral from the firm's own CA/accountant network** — since CAs are a named influencer in the ICP (Part 5), a handful of CA-firm partnerships in the target geography could be disproportionately efficient.

### 13.2 First 100 prospects — a practical build order
1. Pull 300–400 raw leads from IndiaMART/TradeIndia + LinkedIn across the three named sub-segments (electrical, industrial components, packaging), Delhi NCR only.
2. Filter to businesses that show signs of a recurring B2B customer base (not pure retail/consumer listings).
3. Prioritise the first 100 by reachability — a named decision-maker contact beats a generic company inbox every time.
4. Run the first 20–30 as **customer discovery interviews, not sales pitches** (13.3), before pitching anyone.

### 13.3 Customer discovery interview questions
- "Walk me through what happens today between sending an invoice and getting paid."
- "How do you currently know which customers are overdue, and by how much?"
- "What do you use today to track this — Tally, Excel, both, something else?"
- "When was the last time a payment commitment was broken — what happened next?"
- "If you had one dashboard that showed every overdue account ranked by risk, who in your team would use it daily?"
- "What would make you trust a new tool enough to let it send reminders to your customers?"

### 13.4 Demo structure (🟣 recommended, ~20–25 minutes)
1. Two minutes: the specific pain, in their own words from discovery, reflected back.
2. Five minutes: import their *actual* backlog live (CSV/Excel) — the self-serve import is a genuine, fast "wow" moment and a real, working feature, not a mock.
3. Five minutes: Collections Worklist, risk-ranked, using their own imported data.
4. Five minutes: Customer 360 on their single highest-value account.
5. Three minutes: Reports/ageing — "here's your management report, generated in front of you."
6. Close: offer the paid pilot (13.5), not a hard sell on annual plans.

### 13.5 Paid pilot offer
🟣 RECOMMENDATION: a 30-day, low-commitment, **human-invoiced** (not self-serve, since no gateway exists) pilot at the Starter price point, with the founder/team personally doing hands-on onboarding (import assistance) for the first 5–10 customers specifically *because* self-serve onboarding for a Tally/BUSY-habituated business is a real, flagged adoption risk (Part 4.2). This also directly generates the first real pricing-validation evidence the business currently lacks (Part 9's "no proven willingness to pay" gap).

### 13.6 Sales pitch (one-liner, test-ready)
"You've already earned this money — DuesPilot just makes sure you don't have to remember who owes it, when they promised to pay, and whether they actually did."

### 13.7 Common objections & responses
| Objection | Response |
|---|---|
| "We already use Tally/BUSY for this" | "DuesPilot isn't a replacement — it sits next to Tally and does the one thing Tally doesn't: structured, ranked follow-up and a shared record of every promise made." (🟡 honest caveat to hold internally: a real two-way Tally sync doesn't exist yet — lead with the import flow, not a false integration claim) |
| "Will my customers mind being chased by software?" | "Every reminder goes out under your own business name, on a schedule and wording you approve — nothing is sent without your control." |
| "What if it doesn't work for us?" | Lead with the 30-day pilot, not an annual commitment. |
| "Is our data safe?" | Point to role-based access, organisation-level data isolation — avoid overstating security certifications not actually obtained. |

### 13.8 Conversion funnel & weekly KPIs
Funnel: **Leads contacted → Discovery interviews completed → Demos delivered → Pilots started → Pilots converted to paid.**
Weekly KPIs to track from week one (🟣 recommended, since none of this is instrumented yet — Part 13 flags "no product analytics" as a real gap): leads contacted, interviews completed, demos delivered, pilot starts, and — critically, since the product doesn't yet track this itself — manually logged activation signal (did the pilot customer actually import their backlog and log in a second time within 7 days?).

---

## 14. Part 13 — Product Gaps & Business Risks

| Gap / Risk | Severity | Detail |
|---|---|---|
| No payment gateway — no way to collect money without a human | 🔴 Critical | Blocks any real monetisation at scale; every "paid" org today got there manually |
| Email reminders not reliably deliverable to real customers | 🔴 Critical | Resend sandbox-mode limitation; the core "automated reminders" promise is not yet actually deliverable in production |
| Homepage pricing section contradicts the live, implemented plan system | 🔴 Critical | Real inconsistency on the live site today — a prospect who reads the homepage then opens `/pricing` sees two different products |
| No WhatsApp sending despite being central to the pitch | 🟠 High | Marketed capability that does not exist; a direct feature-parity gap vs. Recordent, which has shipped this since 2023 |
| 4 of 5 "advanced" Super-Admin-grantable features aren't enforced | 🟠 High | Risk of selling/granting something that does nothing — currently caught only by an honest internal code comment, not by any customer-facing safeguard |
| Internal feature tracker is stale on a CRITICAL item (billing) | 🟠 High | A real but cheap-to-fix risk: wrong internal information could drive wasted re-work |
| No customer self-service portal | 🟠 High | Company's own internal tracker names this as a direct competitive gap vs. Growfin/Maxyfi/Recordent |
| No Tally/BUSY/Zoho integration | 🟠 High | The single most-requested integration in the target market (🔵 CredFlow leads with exactly this); current workaround (CSV export/import) is workable but is friction at the point of sale |
| No bank-feed/auto-matching reconciliation | 🟡 Medium | A real manual-effort gap, but less urgent than the items above since manual allocation is a working, honestly-marketed interim state |
| No structured support/ticketing system | 🟡 Medium | Fine at current near-zero volume; will need attention before any real pilot cohort |
| No product analytics (GA4/usage tracking) | 🟡 Medium | Company's own tracker flags this; without it, there is no way to measure activation/retention even informally once pilots start |
| Team invite flow doesn't send real email invites | 🟡 Medium | Workable at small scale, won't scale to the larger manufacturer ICP's bigger teams |
| Dispute attachments are metadata-only (no real file storage) | 🟢 Low | Smaller gap than it sounds; invoice attachments do have real storage, disputes don't yet |
| Managed Services has no dedicated ops tooling | 🟡 Medium | Fine to start manually, but shouldn't be sold as a productized service yet |
| Zero proven paying customers / no case studies | 🔴 Critical (as a *business*, not a *product*, risk) | Every pricing, ICP and GTM recommendation in this document is a hypothesis until the first real pilots convert |

🟣 RECOMMENDATION: **fix before acquiring paying customers, in this order**: (1) homepage pricing consistency — a same-day content fix; (2) verify a real sending domain with Resend — an operational task, not engineering; (3) update the internal feature tracker's billing entry — a five-minute data fix; (4) get a payment gateway live, even a simple one, before the first pilot cohort converts to paid, so "convert to paid" doesn't mean "wait for a human to flip a flag" forever.

---

## 15. Part 14 — Final Business Strategy

1. **What DuesPilot should be**: a focused, honestly-scoped receivables *visibility and operations* tool for Indian B2B MSMEs that sell on credit — deliberately not an accounting system, not a lender, not a collections agency, not a credit bureau. The product's existing restraint on this point is a genuine asset; the main risk is marketing copy (WhatsApp, pricing) getting ahead of what's actually built, not the strategic positioning itself.
2. **Primary industry**: industrial distributors & wholesalers (electrical, industrial components, packaging), Delhi NCR first.
3. **Secondary industry**: SME manufacturers selling on credit to dealers/distributors (auto components, electrical products, industrial equipment).
4. **Customer profile to approach first**: the owner-operator of a ₹2–25 crore turnover distributor business who is still personally involved in chasing payments — reachable via trade associations, IndiaMART/TradeIndia-sourced outreach, and CA-firm referrals.
5. **Core problem to sell**: "you have no structured way to know who owes you money, how overdue it is, and whether they kept their promise to pay" — not "AI-powered collections," which overclaims relative to what's built and invites an unfavorable comparison to competitors who really do lead with heavier AI.
6. **5–7 features to focus the pitch on**: (1) one-click Excel/Tally-export import of their existing backlog, (2) the risk-ranked Collections Worklist, (3) Customer 360's unified history, (4) promise-to-pay tracking with broken-promise alerts, (5) dispute management with a documented trail, (6) instant ageing/management reports, (7) the grounded "Ask AI" assistant, explained honestly as grounded-in-your-own-data rather than generic "AI."
7. **What should not be built yet**: a payments/collection-processing feature, a full accounting/ledger module, or a credit-bureau/legal-notices feature — each would either contradict the product's own positioning or require investment (regulatory, compliance) that isn't justified before there's a paying customer base.
8. **How to price the initial product**: keep the live FREE/STARTER(₹999)/GROWTH(₹2,499)/CUSTOM structure — it's reasonably positioned relative to Zoho Books and well below enterprise AR tools — but treat it as a hypothesis to validate through the first 5–10 real pilot conversations, not a finished answer.
9. **How to get the first 5 paying customers**: run them as hands-on, founder-led pilots (Part 12.5) with manual onboarding assistance, invoiced manually (since no gateway exists yet) — treat each one as a paid customer-discovery engagement, not just a sale.
10. **What success should look like after 90 days**: 5+ real paying pilot customers (not demo accounts), each one having actually imported a real invoice backlog and logged in more than once; a documented, repeatable demo script; the Phase-1 critical fixes (Part 8/13) shipped; and at least a rough first read on whether ₹999/₹2,499 pricing holds up in real conversations.
11. **6-month milestones**: a working, verified email sending domain and a live payment gateway in production; at least one of Tally or WhatsApp integration shipped (whichever proves to be the bigger objection in real sales conversations); 15–25 paying customers; the first genuine case study/testimonial.
12. **What makes this scalable over 2–3 years**: the underlying architecture (multi-tenant, role-based, auditable Super Admin layer) is already built the way a platform that serves hundreds of organisations should be built — that is a real, durable asset. Scaling the *business* on top of it depends on closing the monetisation gap (payment gateway), the trust gap (deliverable email, honest AI framing), and the integration gap (Tally) — in that order — before expanding into new industries or geographies.

---

## 16. Sources

**DuesPilot (primary, direct inspection):**
- Source code and database schema: `/home/claude/duespilot` (this repository), audited directly, 2026-12-11.
- Live production database (Neon project `patient-queen-17589109`), read-only queries, 2026-12-11.
- Live site: https://duespilot-nine.vercel.app/

**Competitor and market research (all accessed 2026-12-11; original publication dates noted where shown by the source):**
- CredFlow: SoftwareSuggest, Techjockey ([techjockey.com/detail/credflow](https://www.techjockey.com/detail/credflow)), Stork.ai company profile (funding/NBFC license).
- Kapittx: SourceForge, CBInsights ([cbinsights.com/company/kapittx](https://www.cbinsights.com/company/kapittx/)), PR.com press releases (Aug 2025, May 2025, Jul 2025, Nov 2025), G2.
- Recordent: company LinkedIn page, CXOToday (Apr 2023, credit registry launch), IBS Intelligence (WhatsApp reminders, Nov 2023), Tracxn, PitchBook, mediabrief.com / KNN India ("Indian SME Receivables Report 2026," Jun 2026), CEOWorld (Aug 2024 payment-delay survey).
- Growfin: Capterra, G2 ([g2.com/products/growfin](https://www.g2.com/products/growfin)), Software Advice.
- Zoho Books: zoho.com/in/books/pricing, Capterra, TechRepublic.
- TallyPrime: tallysolutions.com (pricing, credit & cashflow management, AI accounting pages), Capterra.
- BUSY: busy.in/pricing, Capterra, SoftwareAdvice, SoftwareSuggest.
- Vyapar: vyaparapp.in/accounting-pricing, SourceForge, GetApp.
- Refrens: refrens.com (GST billing, accounting software features), Capterra.
- MSME payment delay data: Dun & Bradstreet / Global Alliance for Mass Entrepreneurship "Delayed Payments Report" ([dnb.co.in/file/reports/Delayed-Payments-Report.pdf](https://www.dnb.co.in/file/reports/Delayed-Payments-Report.pdf)); Statista citing GAME/D&B (2021/2022); Recordent's "Indian SME Receivables Report 2026" via KNN India and Telangana Today (Jun 2026); CEOWorld / KNN India coverage of Recordent's 2,800-business payment-delay survey (Aug 2024); Open The Magazine citing GAME/Dun & Bradstreet/Omidyar Network India report (₹10.7 lakh crore stuck in delayed payments); Business Standard archival coverage (2012, 2014, 2020) on MSME receivables surveys and the MSME Act's 45-day payment mandate, TReDS and MSME Samadhaan.

---

## 17. Assumptions & Items Requiring Validation

Everything tagged 🟡 ASSUMPTION above, consolidated for quick reference:

1. Typical business size/employee ranges for the primary and secondary ICPs (Part 4/5) are reasoned estimates, not survey data.
2. Typical payment terms (30–90 days) and the existence of informal term extension are industry-typical judgments, not a DuesPilot-run survey.
3. Current receivables-tracking habits (Excel + phone/WhatsApp) are a reasonable inference from competitor positioning and product design, not direct customer research.
4. All willingness-to-pay statements are inferred from competitor pricing/market presence, not from direct conversations with DuesPilot's own target customers.
5. Adoption objections and sales-cycle difficulty are informed judgment, to be tested in the first real discovery interviews (Part 12.3).
6. AI Gateway cost-per-call and its effect on Growth-tier margin is flagged but not calculated — DuesPilot's actual Vercel AI Gateway billing data would resolve this.
7. The managed-services delivery-cost assumption (people-heavy, software-light) should be validated against an actual pilot engagement.
8. Every GTM figure (lead volumes, conversion assumptions) in Part 12 is a recommended starting plan, not a result.

**What this document could not verify at all**: real customer sentiment, support-ticket volume or patterns (no support-ticketing system exists to query), actual AI Gateway spend, and anything requiring usage data beyond the small number of real/demo organisations currently in the production database.
