// Dates are "YYYY-MM-DD" strings, as the database stores them. "Today" always means today in the mess's time zone.

const pad = (n: number) => String(n).padStart(2, '0')

const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** The day a moment falls on in a time zone. */
export const dayIn = (timeZone: string, moment: Date) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(moment)

/** In components, use `useToday`. */
export const todayIn = (timeZone: string) => dayIn(timeZone, new Date())

/** "9:41 PM", from a full timestamp. */
export const formatTime = (timestamp: string, timeZone: string) => new Date(timestamp).toLocaleTimeString('en-US', { timeZone, hour: 'numeric', minute: '2-digit' })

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

/** "Just now", "5 min ago", "3 h ago", then the date. From a full timestamp. */
export function timeAgo(timestamp: string): string {
  const minutes = Math.floor((Date.now() - Date.parse(timestamp)) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`
  return formatFullDate(timestamp)
}

/** "Today", "Yesterday", "Tomorrow", or the day itself. */
export function formatRelativeDay(iso: string, today: string): string {
  if (iso === today) return 'Today'
  if (iso === addDays(today, -1)) return 'Yesterday'
  if (iso === addDays(today, 1)) return 'Tomorrow'
  return formatDay(iso)
}

type YearMonth = { year: number; monthNo: number }

/** The month a day falls in. */
export function monthOf(iso: string): YearMonth {
  const [year, monthNo] = iso.split('-').map(Number)
  return { year, monthNo }
}

export function daysOf({ year, monthNo }: YearMonth): string[] {
  const count = new Date(year, monthNo, 0).getDate()
  return Array.from({ length: count }, (_, i) => `${year}-${pad(monthNo)}-${pad(i + 1)}`)
}

/** Today if it falls in the month, otherwise the month's nearest day. */
export function nearestDay(month: YearMonth, today: string): string {
  const days = daysOf(month)
  if (today < days[0]) return days[0]
  return today > days[days.length - 1] ? days[days.length - 1] : today
}
