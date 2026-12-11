"use client";

import type { PresetKey } from "@/lib/date-presets";

const QUICK_PRESETS: { key: PresetKey; label: string }[] = [
  { key: "last7", label: "7D" },
  { key: "last30", label: "30D" },
  { key: "last90", label: "90D" },
  { key: "last365", label: "1Y" },
];

export function QuickRangePills({
  active,
  onChange,
}: {
  active: PresetKey | null;
  onChange: (key: PresetKey) => void;
}) {
  return (
    <div className="flex items-center gap-1 rounded-full border border-border bg-surface p-1">
      {QUICK_PRESETS.map((p) => (
        <button
          key={p.key}
          type="button"
          onClick={() => onChange(p.key)}
          className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
            active === p.key ? "bg-blue text-white" : "text-ink-soft hover:bg-bg"
          }`}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
