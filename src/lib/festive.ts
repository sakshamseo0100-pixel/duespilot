// Configurable, temporary Christmas / New Year theme toggle.
//
// Nothing about the festive look is permanently baked into the main
// design — every public-site and dashboard surface that shows a festive
// touch calls getFestiveSeason() and renders nothing once this window has
// passed, no code change or redeploy required. Dates are evaluated in the
// business timezone (Asia/Kolkata / IST) using the Intl API, independent
// of whatever timezone the server process itself happens to be running
// in, so a UTC server doesn't flip the season a few hours early or late.

export type FestiveSeason = "christmas" | "newyear";

const TIMEZONE = "Asia/Kolkata";

// MM-DD, inclusive at both ends, evaluated in TIMEZONE. Override any of
// these from the environment (same MM-DD format) to start the countdown
// earlier, end it sooner, or shift it a particular year — no code change
// needed. NEXT_PUBLIC_ is required so the same values are available to
// both the server-rendered public pages and the client-rendered dashboard.
const CHRISTMAS_START = process.env.NEXT_PUBLIC_FESTIVE_CHRISTMAS_START ?? "12-13";
const CHRISTMAS_END = process.env.NEXT_PUBLIC_FESTIVE_CHRISTMAS_END ?? "12-26";
const NEWYEAR_START = process.env.NEXT_PUBLIC_FESTIVE_NEWYEAR_START ?? "12-27";
const NEWYEAR_END = process.env.NEXT_PUBLIC_FESTIVE_NEWYEAR_END ?? "01-02";

// Master kill switch. Set NEXT_PUBLIC_FESTIVE_THEME_ENABLED=false in the
// environment to turn every festive element off immediately — no design
// code needs touching, and normal DuesPilot branding is what renders.
function festiveEnabled(): boolean {
  return process.env.NEXT_PUBLIC_FESTIVE_THEME_ENABLED !== "false";
}

function istMonthDay(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const month = Number(parts.find((p) => p.type === "month")!.value);
  const day = Number(parts.find((p) => p.type === "day")!.value);
  return month * 100 + day; // e.g. 12-25 -> 1225, sortable/comparable as a plain number
}

function toMMDDNumber(mmdd: string): number {
  const [m, d] = mmdd.split("-").map(Number);
  return m * 100 + d;
}

function inRange(current: number, startMMDD: string, endMMDD: string): boolean {
  const start = toMMDDNumber(startMMDD);
  const end = toMMDDNumber(endMMDD);
  if (start <= end) {
    // A range that doesn't cross the New Year boundary, e.g. 12-15..12-26.
    return current >= start && current <= end;
  }
  // A range that wraps across the New Year boundary, e.g. 12-27..01-02.
  return current >= start || current <= end;
}

/**
 * Which festive season (if any) is active right now, in IST. Returns null
 * outside the configured windows, or whenever the kill switch is off —
 * callers should treat null as "render nothing festive at all".
 */
export function getFestiveSeason(now: Date = new Date()): FestiveSeason | null {
  if (!festiveEnabled()) return null;
  const current = istMonthDay(now);
  if (inRange(current, CHRISTMAS_START, CHRISTMAS_END)) return "christmas";
  if (inRange(current, NEWYEAR_START, NEWYEAR_END)) return "newyear";
  return null;
}

export const FESTIVE_GREETING =
  "Season's Greetings from DuesPilot! Wishing your business a successful and prosperous New Year.";

export const FESTIVE_COPY: Record<FestiveSeason, { label: string; short: string }> = {
  christmas: {
    label: "Merry Christmas",
    short: "Merry Christmas from DuesPilot 🎄",
  },
  newyear: {
    label: "Happy New Year",
    short: "Happy New Year from DuesPilot ✨",
  },
};
