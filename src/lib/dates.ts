const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Dec 2026" — used as the default billing period label. */
export function monthLabel(date: Date = new Date()): string {
  return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function addMonths(date: Date, months: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), 1);
  copy.setMonth(copy.getMonth() + months);
  return copy;
}

/** Period choices for the fee screens, always relative to today. */
export function periodOptions(today: Date = new Date()): string[] {
  const m0 = today;
  const m1 = addMonths(today, 1);
  const m2 = addMonths(today, 2);
  const m5 = addMonths(today, 5);
  const prev = addMonths(today, -1);
  const range = (a: Date, b: Date) => `${MONTHS[a.getMonth()]} - ${monthLabel(b)}`;
  return [
    monthLabel(m0),
    monthLabel(m1),
    `${range(m0, m2)} (Quarterly)`,
    `${range(m0, m5)} (Half-Yearly)`,
    `${monthLabel(prev)} (Arrears)`,
  ];
}
