// Section 16 of the Micro, Small and Medium Enterprises Development Act,
// 2006: a buyer who pays a micro/small supplier late is liable for interest
// at three times the RBI-notified bank rate, compounded monthly from the
// day after the due date until the date of actual payment. This is a
// calculator only — it does not store anything or change any invoice; the
// bank rate is entered by the user on the legal-notice screen because RBI
// revises it periodically and this app has no live feed for it.
export type MsmeInterestResult = {
  daysOverdue: number;
  annualRatePercent: number; // 3x the entered bank rate
  interest: number;
};

export function computeMsmeInterest(
  principal: number,
  dueDate: Date,
  asOfDate: Date,
  bankRatePercent: number
): MsmeInterestResult {
  const annualRatePercent = bankRatePercent * 3;
  const msPerDay = 86_400_000;
  const daysOverdue = Math.max(0, Math.floor((asOfDate.getTime() - dueDate.getTime()) / msPerDay));
  if (daysOverdue <= 0 || principal <= 0) {
    return { daysOverdue: 0, annualRatePercent, interest: 0 };
  }

  const annualRate = annualRatePercent / 100;
  const monthlyRate = annualRate / 12;
  const fullMonths = Math.floor(daysOverdue / 30);
  const remainderDays = daysOverdue - fullMonths * 30;

  // Compound with monthly rests for every completed month...
  let amount = principal;
  for (let i = 0; i < fullMonths; i++) {
    amount += amount * monthlyRate;
  }
  // ...then a simple-interest top-up for the partial month since the last rest.
  amount += amount * (annualRate / 365) * remainderDays;

  return { daysOverdue, annualRatePercent, interest: Math.round((amount - principal) * 100) / 100 };
}
