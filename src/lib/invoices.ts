// Shared invoice logic. The single source of truth for "what is this
// invoice's status and outstanding balance right now" lives here, computed
// from real stored allocation records — never a cached/hardcoded field — per
// the Phase 2 spec (section 3 & 9: "never hardcode dashboard totals").
//
// manualStatus (the `status` column) only matters for the two states a
// human has to set explicitly: CANCELLED and DISPUTED. Every other status
// (UNPAID / PARTIALLY_PAID / PAID / OVERDUE) is derived live from
// amount vs. allocated-payments vs. due date, so it is always correct even
// if a payment was recorded through a different path.

export type EffectiveStatus =
  | "UNPAID"
  | "PARTIALLY_PAID"
  | "PAID"
  | "OVERDUE"
  | "DISPUTED"
  | "CANCELLED";

export function computeEffectiveStatus(args: {
  amount: number;
  allocated: number;
  dueDate: Date;
  manualStatus: EffectiveStatus;
  now?: Date;
}): EffectiveStatus {
  const { amount, allocated, dueDate, manualStatus } = args;
  const now = args.now ?? new Date();

  if (manualStatus === "CANCELLED") return "CANCELLED";
  if (manualStatus === "DISPUTED") return "DISPUTED";

  // Guard against floating point noise (amounts are in rupees, 2dp at most).
  const epsilon = 0.01;
  if (allocated >= amount - epsilon) return "PAID";
  if (allocated > epsilon) return "PARTIALLY_PAID";
  if (dueDate.getTime() < now.getTime()) return "OVERDUE";
  return "UNPAID";
}

export function outstandingOf(amount: number, allocated: number): number {
  // Never negative — an overpayment is a credit, not a negative balance.
  // Overpayment handling (credit notes) is flagged as a Phase 3 item in the
  // final report; for now we clamp at zero and the excess is visible as
  // "allocated > amount" for a human to review.
  return Math.max(Math.round((amount - allocated) * 100) / 100, 0);
}
