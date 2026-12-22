import { and, eq, isNull } from 'drizzle-orm'
import { db } from '../db'
import { months } from '../db/schema'
import { FORBIDDEN } from '../lib/auth-messages'
import type { SessionUser } from './session'

export function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function dailyCount(meal: { breakfastCount: number; lunchCount: number; dinnerCount: number }): number {
  return meal.breakfastCount * 0.5 + meal.lunchCount * 1.0 + meal.dinnerCount * 1.0
}

export async function assertMonthOpen(monthId: number) {
  const [month] = await db.select().from(months).where(and(eq(months.id, monthId), isNull(months.deletedAt))).limit(1)
  if (!month) throw new Error('Month not found')
  if (month.closed) throw new Error('Cannot modify records for a closed month.')
  return month
}

/** True for admins and for the member assigned as this month's manager. */
export function canManage(user: SessionUser, month: { managerId: number | null }): boolean {
  return user.role === 'ADMIN' || (user.memberId !== null && user.memberId === month.managerId)
}

export async function assertCanManageMonth(user: SessionUser, monthId: number) {
  const month = await assertMonthOpen(monthId)
  if (!canManage(user, month)) throw new Error(FORBIDDEN)
  return month
}

export async function getMonthById(monthId: number) {
  const [row] = await db.select().from(months).where(eq(months.id, monthId)).limit(1)
  return row
}

export function eachDayOfMonth(year: number, monthNo: number): string[] {
  const days: string[] = []
  const cursor = new Date(year, monthNo - 1, 1)
  const end = new Date(year, monthNo, 1)
  while (cursor < end) {
    const y = cursor.getFullYear()
    const m = String(cursor.getMonth() + 1).padStart(2, '0')
    const d = String(cursor.getDate()).padStart(2, '0')
    days.push(`${y}-${m}-${d}`)
    cursor.setDate(cursor.getDate() + 1)
  }
  return days
}

export const SLOTS = ['breakfast', 'lunch', 'dinner'] as const

export function isPastDateStr(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  date.setHours(0, 0, 0, 0)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return date < today
}
