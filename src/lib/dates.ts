// Dates are "YYYY-MM-DD" strings in the user's own time zone, as the database stores them.

const pad = (n: number) => String(n).padStart(2, '0')

const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const todayISO = () => toISO(new Date())

export function addDays(iso: string, days: number): string {
  const d = parseISO(iso)
  d.setDate(d.getDate() + days)
  return toISO(d)
}

/** "Tue 22 Dec" */
export function formatDay(iso: string): string {
  const d = parseISO(iso)
  return `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${d.getDate()} ${d.toLocaleDateString('en-US', { month: 'short' })}`
}

/** "22 December 2026", from a full timestamp. */
export function formatFullDate(timestamp: string): string {
  const d = new Date(timestamp)
  return `${d.getDate()} ${d.toLocaleDateString('en-US', { month: 'long' })} ${d.getFullYear()}`
}

/** "Today", "Yesterday", "Tomorrow", or the day itself. */
export function formatRelativeDay(iso: string): string {
  const today = todayISO()
  if (iso === today) return 'Today'
  if (iso === addDays(today, -1)) return 'Yesterday'
  if (iso === addDays(today, 1)) return 'Tomorrow'
  return formatDay(iso)
}

type YearMonth = { year: number; monthNo: number }

export function daysOf({ year, monthNo }: YearMonth): string[] {
  const count = new Date(year, monthNo, 0).getDate()
  return Array.from({ length: count }, (_, i) => `${year}-${pad(monthNo)}-${pad(i + 1)}`)
}

/** Today if it falls in the month, otherwise the month's nearest day. */
export function nearestDay(month: YearMonth): string {
  const days = daysOf(month)
  const today = todayISO()
  if (today < days[0]) return days[0]
  return today > days[days.length - 1] ? days[days.length - 1] : today
}
