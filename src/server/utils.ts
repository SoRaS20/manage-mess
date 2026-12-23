import { and, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '../db'
import { members, months } from '../db/schema'
import { FORBIDDEN } from '../lib/auth-messages'
import { dateOutsideMonth, isInMonth } from '../lib/entry-rules'
import { UserError } from './errors'
import type { SessionUser } from './session'

/**
 * Keeps messes apart. Meals and money belong to a month, so anything that reads or changes
 * them has to find the month here first. Another mess's month looks like it doesn't exist.
 */
export async function findMonth(user: SessionUser, monthId: number) {
  const [month] = await db
    .select()
    .from(months)
    .where(and(eq(months.id, monthId), eq(months.messId, user.mess.id), isNull(months.deletedAt)))
    .limit(1)
  if (!month) throw new UserError('Month not found')
  return month
}

/** The same check for members named in a request. */
export async function assertOwnMembers(user: SessionUser, memberIds: number[]) {
  const ids = [...new Set(memberIds)]
  if (ids.length === 0) return
  const found = await db.$count(members, and(inArray(members.id, ids), eq(members.messId, user.mess.id), isNull(members.deletedAt)))
  if (found !== ids.length) throw new UserError('Member not found')
}

export async function assertMonthOpen(user: SessionUser, monthId: number) {
  const month = await findMonth(user, monthId)
  if (month.closed) throw new UserError('Cannot modify records for a closed month.')
  return month
}

/** Without this, an entry could be pulled out of a closed month by naming an open one. Edits can leave the date out. */
export function assertDateInMonth(month: { year: number; monthNo: number }, date: string | undefined) {
  if (date !== undefined && !isInMonth(month, date)) throw new UserError(dateOutsideMonth(month))
}

/** True for admins and for the member assigned as this month's manager. */
export function canManage(user: SessionUser, month: { managerId: number | null }): boolean {
  return user.role === 'ADMIN' || (user.memberId !== null && user.memberId === month.managerId)
}

export async function assertCanManageMonth(user: SessionUser, monthId: number) {
  const month = await assertMonthOpen(user, monthId)
  if (!canManage(user, month)) throw new UserError(FORBIDDEN)
  return month
}
