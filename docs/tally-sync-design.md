# Tally live sync — design and decision document

**Status:** proposal, nothing built
**Written:** 12 December 2026
**Decision needed:** whether to build this, and in which phase

---

## 1. The constraint everything follows from

Tally is desktop software. There is no Tally cloud, no account we can log into on
the customer's behalf, and no API we can call from our servers.

What Tally does have is a local HTTP server. With *TallyPrime acts as → Server*
(or *Both*) and the gateway enabled under **F1 → Settings → Connectivity**, Tally
listens on port **9000** and accepts XML over HTTP for both reading reports and
writing vouchers and masters.

That port is on the customer's own machine, behind their router, usually on a
dynamic IP, often a laptop that sleeps. Our servers cannot reach it, and asking a
distributor to port-forward 9000 to the internet is both a hard sell and a
genuinely bad idea — the gateway has no authentication of its own, so anyone who
found the port could read and write their books.

**Therefore: live sync requires software running on the customer's machine.** Not
a preference, a consequence. Every vendor who offers this — CredFlow included —
ships a Windows agent. There is no version of this feature without one.

---

## 2. What we already have, and what it does not cover

| Today | Covers | Does not cover |
|---|---|---|
| Tally XML file import | A one-off or occasional load of sales vouchers | Anything automatic; the owner must export and upload each time |
| CSV / Excel import with column mapping | Any system that can produce a sheet | Same — it is a manual step |
| Public API + webhooks (shipped) | Any middleware that can reach us over HTTPS | The Tally side; something still has to read Tally |

The API we just shipped is the half of this problem that is now solved. An agent
would not need any new server-side surface — it would be an API client like any
other. That is worth noting: **the expensive part is the agent, not our backend.**

---

## 3. Architecture

```
Customer's Windows PC                          Our side
┌──────────────────────────┐                  ┌─────────────────────┐
│  TallyPrime               │                  │  DuesPilot API      │
│    HTTP gateway :9000     │                  │   /api/v1/*         │
│          ▲                │                  │          ▲          │
│          │ XML over HTTP  │                  │          │ HTTPS    │
│          │ (localhost)    │                  │          │ Bearer   │
│  ┌───────┴──────────────┐ │   outbound only  │          │          │
│  │  DuesPilot Sync Agent├─┼──────────────────┼──────────┘          │
│  │  (Windows service)   │ │                  │                     │
│  └──────────────────────┘ │                  │  Webhooks ──────────┼──▶ (optional,
└──────────────────────────┘                  └─────────────────────┘     for write-back)
```

**Outbound only.** The agent polls Tally locally and pushes to us over HTTPS. No
inbound connection to the customer's network, no port forwarding, no firewall
exceptions, nothing for us to secure on their premises. This is the single most
important design decision: it removes the entire class of "we need access to your
network" objections and risks.

### What the agent does

1. On a timer (default every 15 minutes), POST a `Day Book` / `Ledger Vouchers`
   request to `http://localhost:9000` for the loaded company, scoped to vouchers
   altered since the last successful run.
2. Parse the XML; map sales vouchers to invoices and receipts to payments.
3. POST them to `/api/v1/invoices` and `/api/v1/payments` using an API key the
   customer generated in Settings.
4. Record the high-water mark locally only after we return 2xx.

Idempotency is already handled by the API we shipped: invoices match on
`invoiceNumber`, payments on `referenceNumber`, customers on `externalId`. A
re-run after a crash, a double-send, or a clock skew creates nothing twice. **The
agent can therefore be dumb and crash-safe**, which is exactly what you want in
software you cannot debug remotely.

---

## 4. Pairing

The customer should never type an API key into a desktop app — they will paste it
into the wrong box, mail it to themselves, or leave it on a shared PC.

Proposed flow:

1. In DuesPilot: **Settings → API & webhooks → Connect Tally** generates a
   short-lived 8-character pairing code (10 minutes, single use).
2. The agent asks for that code on first run.
3. Agent calls `POST /api/v1/agent/pair` with the code and a machine fingerprint;
   we return a scoped API key bound to that agent and mark the code used.
4. The key is stored in **Windows Credential Manager**, not a config file.
5. The dashboard shows the agent: machine name, Tally company, last sync, last
   error — and a **Revoke** button that kills the key immediately.

This needs one new endpoint (`/api/v1/agent/pair`) and a small `sync_agents`
table. Everything else reuses what exists.

---

## 5. Direction of sync

**Phase 1 should be one-way: Tally → DuesPilot.**

Reading Tally is safe. Writing to Tally is not: a bad voucher in someone's books
is an accounting problem, possibly a GST problem, and it is our name on it. The
customer's accountant will not forgive a software bug that put a wrong entry in
the ledger, and we would be debugging it blind on a machine we cannot see.

Write-back (pushing receipts recorded in DuesPilot into Tally) should be a
separate, later, explicitly opt-in phase, with every write logged locally and a
dry-run mode. It is where the real support burden lives.

| Phase | Direction | Objects | Risk |
|---|---|---|---|
| 1 | Tally → DuesPilot | Ledgers (customers), sales vouchers (invoices), receipts (payments) | Low — read only |
| 2 | DuesPilot → Tally | Receipts recorded here | High — writes to their books |

---

## 6. The operational realities nobody mentions in the demo

These are the things that will generate support tickets. They are not edge cases;
they are Tuesday.

- **The gateway only answers for a loaded company.** If the owner closes the
  company or Tally is at the company-select screen, every request returns nothing
  useful. The agent must detect this and report "Tally is running but no company
  is open" rather than "sync failed".
- **Tally must be running at all.** It usually is during business hours and
  usually is not at night, which is exactly when you would want to schedule a
  sync. Sync when the machine is awake, not at a fixed hour.
- **The PC sleeps.** Laptops close at 7pm. The agent needs to catch up on wake,
  not wait for the next tick.
- **Multiple companies.** Many distributors keep two or three. The customer must
  choose which one maps to this DuesPilot organization, and the agent must refuse
  to sync a different one rather than silently mixing books.
- **Financial year rollover.** Voucher numbering restarts. Our `invoiceNumber`
  idempotency key must therefore include the financial year, or April will look
  like a pile of duplicates.
- **Tally versions.** Tally.ERP 9 and TallyPrime differ in XML details, and TDL
  customisations change report output. We should target TallyPrime and say so
  plainly rather than claiming universal support.
- **Antivirus.** A small unsigned exe that reads accounting data and makes network
  calls is exactly what heuristics flag. A code-signing certificate is not
  optional; budget for one.

---

## 7. What it costs to build

Rough, assuming one competent Windows developer and our existing API:

| Item | Estimate |
|---|---|
| Agent: Tally XML read, mapping, incremental sync, local state | 3–4 weeks |
| Pairing flow, both ends | 3–4 days |
| Installer (MSI), Windows service, auto-update | 1–2 weeks |
| Dashboard: agent status, errors, revoke | 3–4 days |
| Code-signing certificate | ~₹25,000–40,000/year |
| Testing across Tally versions and real company data | 1–2 weeks |
| **Phase 1 total** | **~8–10 weeks** |

Then it never stops: every Tally release, every Windows update, every antivirus
false positive is yours. **This is a product with ongoing cost, not a feature that
ships once.** That is the honest framing for the build-or-not decision.

---

## 8. Cheaper paths worth considering first

Before committing 8–10 weeks:

1. **Scheduled file export.** Tally can export a Day Book to XML. A documented
   routine plus our existing import gets a customer 80% of the value today, at
   zero engineering cost. Worth testing whether owners actually mind doing it —
   my guess is the ones with an accountant will not.
2. **Partner with an existing Tally connector vendor.** Several already ship
   agents and expose webhooks or files. They push into our API; we build nothing.
   Revenue share is cheaper than 10 weeks plus perpetual maintenance.
3. **Let the market tell you.** We now have an API and webhooks. If a customer's
   own IT person or a local Tally developer wires it up in a week, that is signal
   that the integration surface is sufficient and the agent is not the bottleneck.

**Recommendation:** do not build the agent yet. Ship the file-export routine as a
documented workflow, point integrators at the API, and build the agent only once
there are paying customers who have refused to buy without it — with names
attached, not as a guess. The panel asked for "Tally sync" in the abstract; it is
worth finding out how many mean "I will not do a manual export" versus "I assumed
it was automatic".

---

## 9. If we do build it

Smallest honest first release:

- TallyPrime only, one company, one-way, sales vouchers and receipts only.
- Sync every 15 minutes while Tally is open; catch up on wake.
- Status visible in the dashboard, including the three failure states that matter:
  Tally not running, no company loaded, wrong company.
- Revoke from the dashboard kills it immediately.
- No write-back, and say so on the pricing page rather than letting the customer
  assume.
