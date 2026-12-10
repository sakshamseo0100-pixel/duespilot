"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { formatINR } from "@/lib/utils";
import { api } from "@/lib/api-client";
import { useSession } from "@/components/dashboard/SessionContext";

type Summary = { totals: { totalOutstanding: number; overdueAmount: number } };

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

// Shown once per browser session (not on every dashboard page nav, and not
// again until the next fresh login) so it's a greeting, not a nag. Carries
// one real, live number — never just decorative chrome.
export function WelcomePopup() {
  const session = useSession();
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    const key = `duespilot_welcome_shown_${session.id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    setOpen(true);
    api.get<Summary>("/api/reports/summary").then(setSummary).catch(() => setSummary(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const firstName = session.name.split(" ")[0];
  const overdue = summary?.totals.overdueAmount ?? 0;

  return (
    <Modal open={open} onClose={() => setOpen(false)} title={`${greeting()}, ${firstName}`}>
      <div className="space-y-4">
        <p className="text-sm text-ink-soft">Welcome back to {session.organizationName} on DuesPilot.</p>

        {summary && overdue > 0.01 && (
          <div className="rounded-lg bg-red-50 p-4">
            <p className="text-sm text-ink">
              You have <span className="font-semibold text-error">{formatINR(overdue)}</span> overdue right now.
            </p>
            <Link
              href="/dashboard/collections"
              onClick={() => setOpen(false)}
              className="mt-2 inline-block text-sm font-medium text-blue hover:underline"
            >
              Open the Collections Worklist &rarr;
            </Link>
          </div>
        )}
        {summary && overdue <= 0.01 && (
          <div className="rounded-lg bg-green-50 p-4">
            <p className="text-sm text-ink">Nothing overdue right now &mdash; you&rsquo;re all caught up.</p>
          </div>
        )}

        <Button className="w-full" onClick={() => setOpen(false)}>Let&rsquo;s go</Button>
      </div>
    </Modal>
  );
}
