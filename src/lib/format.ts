const centsFmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const numberFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

/** ৳1,200 or ৳1,200.50, or BDT 1,200 when the currency is letters. Whole amounts drop the decimals, so they are quicker to read. */
export function formatMoney(amount: number, currency: string): string {
  const abs = Math.abs(amount)
  const symbol = /[a-z]$/i.test(currency) ? `${currency}\u00a0` : currency
  return `${amount < 0 ? '−' : ''}${symbol}${Number.isInteger(abs) ? numberFmt.format(abs) : centsFmt.format(abs)}`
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
