#!/usr/bin/env node
/*
 * DuesPilot -> TallyPrime automatic sync bridge.
 * ------------------------------------------------
 *
 * Why this exists: TallyPrime has no cloud API. The only thing it listens
 * on is a local HTTP XML gateway (http://127.0.0.1:9000 by default) that
 * only ever works on the computer Tally itself is running on. So this
 * script has to run on THAT computer — it pulls your data from DuesPilot
 * with your own API key, and posts it straight into Tally's local gateway.
 * Nobody outside your computer is involved, and no DuesPilot credential
 * other than your own API key is needed.
 *
 * ONE-TIME SETUP IN TALLYPRIME
 *   F1 (Help) > Settings > Connectivity, and turn on the "Client/Server
 *   configuration (ODBC)" / XML Server on port 9000 (the exact wording
 *   varies a little by Tally version — search Tally's own help for
 *   "XML Server" if you don't see it under Connectivity).
 *
 * ONE-TIME SETUP HERE
 *   1. In DuesPilot: Settings > API & Webhooks > create an API key
 *      (Read-only scope is enough).
 *   2. Copy config.example.json to config.json, next to this file, and
 *      fill in "apiKey" (and "baseUrl" only if your DuesPilot URL is
 *      different from the default below).
 *   3. Make sure Node.js is installed on this computer (node -v). No
 *      npm install is needed — this script only uses Node's built-ins.
 *   4. Run once by hand to check it: node tally-sync.js
 *   5. Then schedule it to run every 15-30 minutes:
 *        - Windows: Task Scheduler -> create a Basic Task -> Action
 *          "Start a program" -> Program: node, Arguments: tally-sync.js,
 *          Start in: the folder this file is in.
 *        - Mac/Linux: a cron entry, e.g. (every 15 minutes)
 *          0,15,30,45 * * * * cd /path/to/tally-sync && node tally-sync.js
 *
 * IMPORTANT — PLEASE READ
 *   Tally's XML import format is real and documented by Tally, but it is
 *   known to fail silently on some ledger/voucher setups rather than give
 *   a clear error. For the first several runs, open TallyPrime afterwards
 *   and check the Day Book / ledgers to confirm the vouchers look right —
 *   ideally point this at a backup or test company first, not your live
 *   one, until you're confident in the result. Every run writes a full log
 *   to the logs/ folder next to this file either way, so you can always
 *   see exactly what was sent and what Tally said back.
 *
 *   This only ever creates ledgers/vouchers (Sales and Receipt) — it never
 *   deletes or edits anything in Tally, and it never sends anything back
 *   to DuesPilot. If the same invoice or payment is posted twice (e.g. a
 *   run is re-tried), Tally itself is relied on to reject the duplicate
 *   voucher number — that is normal Tally behaviour, not something this
 *   script adds.
 *
 *   DuesPilot always sends every customer's ledger in each export (not just
 *   new ones), so this script keeps its own list of ledger names it has
 *   already sent (in state.json) and skips those on later runs — otherwise
 *   every single run would try to re-create all of them. One side effect:
 *   if you rename a customer or edit their GSTIN/address/phone in DuesPilot
 *   after their first sync, this script will not push that change into
 *   Tally by itself. To force one customer to resend, remove their name
 *   from the "knownLedgers" list in state.json and run this again.
 */

const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");

const DIR = __dirname;
const CONFIG_PATH = path.join(DIR, "config.json");
const STATE_PATH = path.join(DIR, "state.json");
const LOGS_DIR = path.join(DIR, "logs");

function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    console.error(
      `No config.json found at ${CONFIG_PATH}.\n` +
        `Copy config.example.json to config.json and fill in your DuesPilot API key first.`
    );
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  if (!raw.apiKey || typeof raw.apiKey !== "string") {
    console.error("config.json is missing a valid \"apiKey\".");
    process.exit(1);
  }
  return {
    apiKey: raw.apiKey,
    baseUrl: (raw.baseUrl || "https://duespilot-nine.vercel.app").replace(/\/+$/, ""),
    tallyHost: raw.tallyHost || "127.0.0.1",
    tallyPort: raw.tallyPort || 9000,
    lookbackHoursOnFirstRun: raw.lookbackHoursOnFirstRun || 24,
  };
}

function loadState() {
  if (!fs.existsSync(STATE_PATH)) return { lastSyncedAt: null, knownLedgers: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
    return { lastSyncedAt: parsed.lastSyncedAt ?? null, knownLedgers: parsed.knownLedgers ?? [] };
  } catch {
    return { lastSyncedAt: null, knownLedgers: [] };
  }
}

function saveState(state) {
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
}

function ensureLogsDir() {
  if (!fs.existsSync(LOGS_DIR)) fs.mkdirSync(LOGS_DIR, { recursive: true });
}

function getXml(cfg, since, until) {
  const url = new URL(`${cfg.baseUrl}/api/v1/tally-export`);
  url.searchParams.set("since", since);
  url.searchParams.set("to", until);
  const lib = url.protocol === "http:" ? http : https;
  return new Promise((resolve, reject) => {
    const req = lib.get(
      url,
      { headers: { Authorization: `Bearer ${cfg.apiKey}` } },
      (res) => {
        let body = "";
        res.on("data", (c) => (body += c));
        res.on("end", () => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            resolve(body);
          } else {
            reject(new Error(`DuesPilot export failed (HTTP ${res.statusCode}): ${body.slice(0, 500)}`));
          }
        });
      }
    );
    req.on("error", reject);
  });
}

function postToTally(cfg, xml) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: cfg.tallyHost,
        port: cfg.tallyPort,
        method: "POST",
        path: "/",
        headers: { "Content-Type": "text/xml", "Content-Length": Buffer.byteLength(xml) },
      },
      (res) => {
        let body = "";
        res.on("data", (c) => (body += c));
        res.on("end", () => resolve({ statusCode: res.statusCode, body }));
      }
    );
    req.on("error", (err) =>
      reject(
        new Error(
          `Could not reach TallyPrime at http://${cfg.tallyHost}:${cfg.tallyPort} - ` +
            `is Tally open on this computer, and is its XML Server turned on? (${err.message})`
        )
      )
    );
    req.write(xml);
    req.end();
  });
}

// DuesPilot's export always includes every customer's ledger (so vouchers
// always resolve against the right party, even an old one outside the date
// range) — not just ones new since last time. Drop the ledger blocks this
// script has already sent before, so a run only ever asks Tally to create
// ledgers it doesn't have yet. Vouchers are always kept: Tally itself is
// relied on to reject a duplicate voucher number.
function splitTallyMessages(xml) {
  return xml.match(/<TALLYMESSAGE[^>]*>[\s\S]*?<\/TALLYMESSAGE>/g) || [];
}

function filterNewLedgers(xml, knownLedgerSet) {
  const messages = splitTallyMessages(xml);
  const kept = [];
  const newLedgerNames = [];
  let salesCount = 0;
  let receiptCount = 0;

  for (const block of messages) {
    const ledgerMatch = block.match(/<LEDGER NAME="([^"]*)"/);
    if (ledgerMatch) {
      const name = ledgerMatch[1];
      if (knownLedgerSet.has(name)) continue; // already sent — skip
      newLedgerNames.push(name);
      kept.push(block);
      continue;
    }
    if (/VCHTYPE="Sales"/.test(block)) salesCount++;
    if (/VCHTYPE="Receipt"/.test(block)) receiptCount++;
    kept.push(block);
  }

  const body =
    `<ENVELOPE>\n<HEADER>\n<TALLYREQUEST>Import Data</TALLYREQUEST>\n</HEADER>\n<BODY>\n<IMPORTDATA>\n` +
    `<REQUESTDESC>\n<REPORTNAME>All Masters</REPORTNAME>\n</REQUESTDESC>\n<REQUESTDATA>\n` +
    `${kept.join("\n")}\n</REQUESTDATA>\n</IMPORTDATA>\n</BODY>\n</ENVELOPE>`;

  return {
    xml: body,
    newLedgerNames,
    ledgerCount: newLedgerNames.length,
    salesCount,
    receiptCount,
    isEmpty: kept.length === 0,
  };
}

async function main() {
  const cfg = loadConfig();
  const state = loadState();
  const knownLedgerSet = new Set(state.knownLedgers);
  ensureLogsDir();

  const now = new Date();
  const since = state.lastSyncedAt
    ? new Date(state.lastSyncedAt)
    : new Date(now.getTime() - cfg.lookbackHoursOnFirstRun * 3600 * 1000);

  console.log(`Syncing DuesPilot changes from ${since.toISOString()} to ${now.toISOString()} ...`);

  const rawXml = await getXml(cfg, since.toISOString(), now.toISOString());
  const filtered = filterNewLedgers(rawXml, knownLedgerSet);
  console.log(
    `Got ${filtered.ledgerCount} new ledger(s), ${filtered.salesCount} sales voucher(s), ` +
      `${filtered.receiptCount} receipt voucher(s) to send.`
  );

  if (filtered.isEmpty) {
    console.log("Nothing new to send. Not touching Tally.");
    saveState({ lastSyncedAt: now.toISOString(), knownLedgers: [...knownLedgerSet] });
    return;
  }

  const result = await postToTally(cfg, filtered.xml);
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  const logPath = path.join(LOGS_DIR, `${stamp}.log`);
  fs.writeFileSync(
    logPath,
    `Sent (HTTP ${result.statusCode}):\n${filtered.xml}\n\n--- Tally's response ---\n${result.body}\n`
  );

  const hasLineError = /<LINEERROR>/i.test(result.body);
  if (hasLineError) {
    console.error(
      `Tally reported at least one error — see ${logPath} for the full response. ` +
        `Not advancing the sync marker, so this same range will be retried next run.`
    );
    process.exitCode = 1;
    return;
  }

  console.log(`Done. Full log: ${logPath}`);
  for (const name of filtered.newLedgerNames) knownLedgerSet.add(name);
  saveState({ lastSyncedAt: now.toISOString(), knownLedgers: [...knownLedgerSet] });
}

main().catch((err) => {
  console.error(err.message || err);
  process.exitCode = 1;
});
