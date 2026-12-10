import type { RangeReportDay } from "@/lib/api-client";

export type ActivityBucket = {
  label: string;
  newCustomers: number;
  invoicesCreated: number;
  paymentsReceivedAmount: number;
  disputesRaised: number;
  reconciliationsCount: number;
};

function shortDate(dayStr: string): string {
  return new Date(`${dayStr}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function monthLabel(dayStr: string): string {
  return new Date(`${dayStr}T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

// Charts stay readable whatever range is picked: a day's a bar for short
// ranges (<=62 days), but a 90-day or full-year range collapses into one
// bar per calendar month instead of dozens of illegible daily bars. The
// summary totals above the chart are always the exact sum of the real
// per-day rows, independent of this bucketing.
export function bucketActivity(daily: RangeReportDay[]): ActivityBucket[] {
  if (daily.length <= 62) {
    return daily.map((d) => ({
      label: shortDate(d.day),
      newCustomers: d.newCustomers,
      invoicesCreated: d.invoicesCreated,
      paymentsReceivedAmount: d.paymentsReceivedAmount,
      disputesRaised: d.disputesRaised,
      reconciliationsCount: d.reconciliationsCount,
    }));
  }
  const byMonth = new Map<string, ActivityBucket>();
  for (const d of daily) {
    const key = d.day.slice(0, 7);
    const bucket = byMonth.get(key) ?? {
      label: monthLabel(d.day), newCustomers: 0, invoicesCreated: 0,
      paymentsReceivedAmount: 0, disputesRaised: 0, reconciliationsCount: 0,
    };
    bucket.newCustomers += d.newCustomers;
    bucket.invoicesCreated += d.invoicesCreated;
    bucket.paymentsReceivedAmount += d.paymentsReceivedAmount;
    bucket.disputesRaised += d.disputesRaised;
    bucket.reconciliationsCount += d.reconciliationsCount;
    byMonth.set(key, bucket);
  }
  return [...byMonth.values()];
}
