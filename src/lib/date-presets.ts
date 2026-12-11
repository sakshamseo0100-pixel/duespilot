// Shared date-range presets for the dashboard's date-range picker
// (src/components/dashboard/DateRangePicker.tsx), used on both the Reports
// page and the Overview dashboard. All computed from the browser's local
// "today" so the ranges match what the person actually sees on their clock.

export type PresetKey =
  | "today" | "yesterday" | "thisWeek" | "last7" | "lastWeek" | "last28"
  | "last30" | "thisMonth" | "lastMonth" | "last90" | "last365" | "quarterToDate"
  | "thisYear" | "lastYear" | "custom";

export const PRESETS: { key: PresetKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "thisWeek", label: "This week (Sun–Today)" },
  { key: "last7", label: "Last 7 days" },
  { key: "lastWeek", label: "Last week (Sun–Sat)" },
  { key: "last28", label: "Last 28 days" },
  { key: "last30", label: "Last 30 days" },
  { key: "thisMonth", label: "This month" },
  { key: "lastMonth", label: "Last month" },
  { key: "last90", label: "Last 90 days" },
  { key: "last365", label: "Last 365 days" },
  { key: "quarterToDate", label: "Quarter to date" },
  { key: "thisYear", label: "This year (Jan–Today)" },
  { key: "lastYear", label: "Last calendar year" },
  { key: "custom", label: "Custom" },
];

function startOfDay(d: Date): Date {
  const n = new Date(d);
  n.setHours(0, 0, 0, 0);
  return n;
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function presetRange(key: PresetKey): { start: Date; end: Date } {
  const today = startOfDay(new Date());
  switch (key) {
    case "today":
      return { start: today, end: today };
    case "yesterday": {
      const y = addDays(today, -1);
      return { start: y, end: y };
    }
    case "thisWeek":
      return { start: addDays(today, -today.getDay()), end: today };
    case "last7":
      return { start: addDays(today, -6), end: today };
    case "lastWeek": {
      const thisSunday = addDays(today, -today.getDay());
      return { start: addDays(thisSunday, -7), end: addDays(thisSunday, -1) };
    }
    case "last28":
      return { start: addDays(today, -27), end: today };
    case "last30":
      return { start: addDays(today, -29), end: today };
    case "thisMonth":
      return { start: new Date(today.getFullYear(), today.getMonth(), 1), end: today };
    case "lastMonth": {
      const firstThis = new Date(today.getFullYear(), today.getMonth(), 1);
      const lastPrev = addDays(firstThis, -1);
      return { start: new Date(lastPrev.getFullYear(), lastPrev.getMonth(), 1), end: lastPrev };
    }
    case "last90":
      return { start: addDays(today, -89), end: today };
    case "last365":
      return { start: addDays(today, -364), end: today };
    case "quarterToDate": {
      const q = Math.floor(today.getMonth() / 3);
      return { start: new Date(today.getFullYear(), q * 3, 1), end: today };
    }
    case "thisYear":
      return { start: new Date(today.getFullYear(), 0, 1), end: today };
    case "lastYear":
      return { start: new Date(today.getFullYear() - 1, 0, 1), end: new Date(today.getFullYear() - 1, 11, 31) };
    default:
      return { start: today, end: today };
  }
}

export function formatRangeLabel(start: string, end: string): string {
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  const dayMonth: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  const eLabel = e.toLocaleDateString("en-IN", { ...dayMonth, year: "numeric" });
  if (start === end) return eLabel;
  const sameYear = s.getFullYear() === e.getFullYear();
  const sLabel = s.toLocaleDateString("en-IN", sameYear ? dayMonth : { ...dayMonth, year: "numeric" });
  return `${sLabel} – ${eLabel}`;
}
