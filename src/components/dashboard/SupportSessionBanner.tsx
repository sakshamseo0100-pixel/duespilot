"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, Loader2 } from "lucide-react";
import { api } from "@/lib/api-client";

export function SupportSessionBanner({
  reason,
  expiresAt,
  homeOrganizationName,
}: {
  reason: string;
  expiresAt: string; // ISO
  homeOrganizationName: string;
}) {
  const router = useRouter();
  const [ending, setEnding] = useState(false);
  const [minutesLeft, setMinutesLeft] = useState(() =>
    Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 60000))
  );

  useEffect(() => {
    const t = setInterval(() => {
      setMinutesLeft(Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 60000)));
    }, 30_000);
    return () => clearInterval(t);
  }, [expiresAt]);

  async function endSession() {
    setEnding(true);
    try {
      await api.post("/api/admin/support-sessions/end", {});
    } finally {
      router.push("/admin");
      router.refresh();
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-500 px-4 py-2 text-sm font-medium text-white">
      <span className="flex items-center gap-2">
        <ShieldAlert className="h-4 w-4 shrink-0" />
        Support Access Mode — viewing as {homeOrganizationName}&rsquo;s admin · reason: {reason} · expires in{" "}
        {minutesLeft}m
      </span>
      <button
        onClick={endSession}
        disabled={ending}
        className="flex items-center gap-1.5 rounded-md bg-white/20 px-2.5 py-1 text-xs font-semibold hover:bg-white/30 disabled:opacity-60"
      >
        {ending && <Loader2 className="h-3 w-3 animate-spin" />}
        End support access
      </button>
    </div>
  );
}
