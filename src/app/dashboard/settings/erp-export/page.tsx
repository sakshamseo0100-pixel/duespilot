"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Lock, Loader2, FileCode, FileSpreadsheet } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api-client";

type Format = "tally" | "busy";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}
function thirtyDaysAgoIso() {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString().slice(0, 10);
}

export default function ErpExportPage() {
  const [from, setFrom] = useState(thirtyDaysAgoIso());
  const [to, setTo] = useState(todayIso());
  const [downloading, setDownloading] = useState<Format | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [planLocked, setPlanLocked] = useState(false);

  async function download(format: Format) {
    setDownloading(format);
    setError(null);
    try {
      const params = new URLSearchParams({ format, from, to });
      const res = await fetch(`/api/integrations/tally-busy?${params.toString()}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.code === "FEATURE_NOT_AVAILABLE") {
          setPlanLocked(true);
          return;
        }
        throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status, data.fields, data);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = format === "tally" ? "duespilot-tally-export.xml" : "duespilot-busy-export.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate the export.");
    } finally {
      setDownloading(null);
    }
  }

  if (planLocked) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <Lock className="mx-auto h-8 w-8 text-ink-soft" />
        <h1 className="mt-3 text-lg font-bold text-ink">Tally / Busy export is a Growth-plan feature</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Upgrade your plan to export your customers, invoices and payments as Tally or Busy import files.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <Link href="/dashboard/billing" className="rounded-lg bg-blue px-4 py-2 text-sm font-semibold text-white">
            Upgrade Plan
          </Link>
          <Link href="/dashboard/settings" className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-ink">
            Back
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/dashboard/settings" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Back to Settings
      </Link>

      <div>
        <h1 className="text-xl font-bold text-ink">Tally / Busy Export</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Tally and Busy are desktop accounting software — neither gives outside apps a live, credential-based
          connection. The only real way in is the same one their own &ldquo;Import Data&rdquo; screens already
          support: a file in their format. Pick a date range, download the file below, then import it from
          inside your own Tally or Busy.
        </p>
      </div>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Date range</h2></CardHeader>
        <CardBody>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium text-ink">From (invoice / payment date)</span>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-ink">To</span>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm"
              />
            </label>
          </div>
          <p className="mt-2 text-xs text-ink-soft">
            All of your customers are always included (as ledgers/parties), so invoices and payments outside
            this range still resolve correctly against the right party on the Tally/Busy side.
          </p>
        </CardBody>
      </Card>

      {error && (
        <p className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">{error}</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardBody className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-light text-blue">
                <FileCode className="h-4.5 w-4.5" />
              </span>
              <p className="font-semibold text-ink">Tally (XML)</p>
            </div>
            <p className="text-xs text-ink-soft">
              Customer ledgers (under Sundry Debtors), Sales vouchers for invoices, and Receipt vouchers for
              payments. In TallyPrime: Gateway of Tally &rarr; Import Data &rarr; XML, and select this file.
            </p>
            <Button size="sm" onClick={() => download("tally")} disabled={downloading !== null}>
              {downloading === "tally" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Download Tally XML
            </Button>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-light text-blue">
                <FileSpreadsheet className="h-4.5 w-4.5" />
              </span>
              <p className="font-semibold text-ink">Busy (Excel)</p>
            </div>
            <p className="text-xs text-ink-soft">
              Three sheets — Party Master, Sale Vouchers, Receipt Vouchers. In Busy: Administration &rarr; Data
              Export/Import &rarr; Import Masters/Vouchers from Excel, then map these columns to Busy&rsquo;s fields.
            </p>
            <Button size="sm" onClick={() => download("busy")} disabled={downloading !== null}>
              {downloading === "busy" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Download Busy Excel
            </Button>
          </CardBody>
        </Card>
      </div>

      <p className="text-xs text-ink-soft">
        Tally&rsquo;s XML import can fail silently on a company with unusual ledger/voucher settings — we
        recommend trying this on a backup or test company first before importing into your live books.
      </p>

      <Card>
        <CardHeader><h2 className="font-semibold text-ink">Automatic sync to Tally (advanced)</h2></CardHeader>
        <CardBody className="space-y-3">
          <p className="text-sm text-ink-soft">
            Want this to happen on its own instead of downloading a file each time? TallyPrime has no cloud
            API — the only thing it listens on is a local gateway that only works on the computer Tally
            itself runs on. So a small script has to run <em>there</em>: it pulls new data from DuesPilot
            using your own API key and posts it straight into Tally, on a schedule you set up (every 15-30
            minutes, via Windows Task Scheduler or cron). No DuesPilot credential beyond your own API key is
            used, and nothing of yours is shared with us or anyone else.
          </p>
          <p className="text-sm text-ink-soft">
            This only works for Tally — Busy has no equivalent local API to push into, so Busy stays a
            manual download + import for now.
          </p>
          <div className="flex flex-wrap gap-4 text-sm font-medium text-blue">
            <a href="/tally-sync/tally-sync.js" download className="hover:underline">tally-sync.js</a>
            <a href="/tally-sync/config.example.json" download className="hover:underline">config.example.json</a>
            <a href="/tally-sync/README.md" download className="hover:underline">README.md (full setup steps)</a>
          </div>
          <p className="text-xs text-warning">
            Read the README before relying on this — it explains the one-time Tally setting to turn on, and
            why we recommend testing against a backup company first.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
