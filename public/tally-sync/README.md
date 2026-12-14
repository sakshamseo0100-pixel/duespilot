# DuesPilot → TallyPrime automatic sync

TallyPrime does not have a cloud API — the only thing it exposes is a local
HTTP gateway (`http://127.0.0.1:9000` by default) that only ever listens on
the computer Tally is running on. So "automatic" sync has to run **on that
same computer**: this small script pulls new data from DuesPilot with your
own API key and posts it straight into Tally's local gateway, on a schedule
you set up yourself (Windows Task Scheduler, or cron on Mac/Linux).

No DuesPilot credential other than your own API key is used, and nothing
leaves your computer except the request to DuesPilot's own API.

## One-time setup in TallyPrime

1. Open TallyPrime → **F1 (Help) → Settings → Connectivity**.
2. Turn on the XML/ODBC server, port **9000** (default). The exact menu
   wording varies a little by Tally version — search Tally's own Help for
   "XML Server" if you don't see this under Connectivity.

## One-time setup here

1. In DuesPilot: **Settings → API & Webhooks → Create API key** (Read-only
   scope is enough — this script never writes back to DuesPilot).
2. Make sure [Node.js](https://nodejs.org) is installed on **this same
   computer** (the one Tally runs on): run `node -v` in a terminal/command
   prompt to check. No `npm install` is needed — the script only uses
   Node's built-in modules.
3. Copy `config.example.json` to `config.json` in this same folder, and
   paste your API key into it.
4. Run it once by hand to check everything works:
   ```
   node tally-sync.js
   ```
5. Schedule it to run every 15–30 minutes:
   - **Windows**: Task Scheduler → Create Basic Task → Action: "Start a
     program" → Program: `node`, Arguments: `tally-sync.js`, "Start in":
     this folder.
   - **Mac/Linux**: a cron entry, e.g. (every 15 minutes)
     ```
     0,15,30,45 * * * * cd /path/to/tally-sync && node tally-sync.js
     ```

## What it does each run

- Reads `state.json` for the last successful sync time (first run looks
  back 24 hours by default — change `lookbackHoursOnFirstRun` in
  `config.json` if you want more).
- Calls DuesPilot's `/api/v1/tally-export` with your API key to get only
  what changed since then, as Tally-format XML.
- Posts that XML straight to Tally's local gateway.
- Writes the full request and Tally's raw response to `logs/<time>.log`,
  every run, whether it succeeds or not.
- Only moves the "last synced" marker forward if Tally's response had no
  `<LINEERROR>` — otherwise the same time range is retried on the next run,
  and the log is there so you can see what Tally objected to.

## Please read before you rely on this

Tally's XML import format is real and documented by Tally itself, but it is
known to fail silently on some ledger/voucher setups rather than give a
clear error. **For the first several runs, open TallyPrime afterwards and
check the Day Book / ledgers** to confirm the vouchers look right — ideally
point this at a backup or test company first, not your live one, until
you're confident. This only ever *creates* ledgers and vouchers (Sales and
Receipt) — it never edits or deletes anything in Tally, and it relies on
Tally itself to reject a duplicate voucher number if the same invoice or
payment is ever sent twice.

If you'd rather stay fully in control of what gets imported and when, the
manual export (Settings → Tally / Busy Export in DuesPilot) gives you the
same data as a file you review and import yourself through Tally's own
Import Data screen — no script required.
