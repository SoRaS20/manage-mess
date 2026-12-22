const takaFmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const numberFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

/** ৳1,200 or ৳1,200.50. Whole amounts drop the decimals, so they are quicker to read. */
export function formatTaka(amount: number): string {
  const abs = Math.abs(amount)
  return `${amount < 0 ? '−' : ''}৳${Number.isInteger(abs) ? numberFmt.format(abs) : takaFmt.format(abs)}`
}

export function formatNumber(value: number): string {
  return numberFmt.format(value)
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export function monthLabel(month: { year: number; monthNo: number }): string {
  return `${MONTH_NAMES[month.monthNo - 1]} ${month.year}`
}
