"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar } from "lucide-react";
import { PRESETS, presetRange, toDateStr, formatRangeLabel, type PresetKey } from "@/lib/date-presets";

// A Google-Analytics-style date range control: a button showing the current
// range, opening a panel with quick presets (Today, Last 7 days, Last 28
// days, This month, …) on the left and a custom start/end date pair on the
// right. Used on both the Reports page and the Overview dashboard so every
// "how much happened in X" chart can be re-scoped to any period.
export function DateRangePicker({
  start,
  end,
  onChange,
}: {
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [customStart, setCustomStart] = useState(start);
  const [customEnd, setCustomEnd] = useState(end);
  const ref = useRef<HTMLDivElement>(null);
  const today = toDateStr(new Date());

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setShowCustom(false);
      }
    }
    if (open) document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  function applyPreset(key: PresetKey) {
    if (key === "custom") {
      setCustomStart(start);
      setCustomEnd(end);
      setShowCustom(true);
      return;
    }
    const { start: s, end: e } = presetRange(key);
    onChange(toDateStr(s), toDateStr(e));
    setOpen(false);
    setShowCustom(false);
  }

  function applyCustom() {
    if (customStart && customEnd && customStart <= customEnd) {
      onChange(customStart, customEnd);
      setOpen(false);
      setShowCustom(false);
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:border-blue/40"
      >
        <Calendar className="h-4 w-4 text-ink-soft" />
        {formatRangeLabel(start, end)}
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 flex w-[320px] overflow-hidden rounded-xl border border-border bg-surface shadow-xl">
          <div className="max-h-80 w-36 shrink-0 overflow-y-auto border-r border-border py-2">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                onClick={() => applyPreset(p.key)}
                className="block w-full px-3 py-1.5 text-left text-xs leading-snug text-ink hover:bg-bg"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex-1 p-3">
            {showCustom ? (
              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-ink-soft">
                  Start date
                  <input
                    type="date"
                    value={customStart}
                    max={customEnd || today}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border px-2 py-1.5 text-sm outline-none focus:border-blue"
                  />
                </label>
                <label className="block text-xs font-medium text-ink-soft">
                  End date
                  <input
                    type="date"
                    value={customEnd}
                    min={customStart}
                    max={today}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border px-2 py-1.5 text-sm outline-none focus:border-blue"
                  />
                </label>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    onClick={() => { setOpen(false); setShowCustom(false); }}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-soft hover:bg-bg"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={applyCustom}
                    className="rounded-lg bg-blue px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1d4ed8]"
                  >
                    Apply
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-ink-soft">
                Pick a quick range on the left, or choose <span className="font-medium text-ink">Custom</span> to set exact dates.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
