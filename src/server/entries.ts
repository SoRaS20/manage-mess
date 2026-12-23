import { and, eq, isNull, sql } from 'drizzle-orm'
import { db } from '../db'
import { bazar, expenses, meals } from '../db/schema'
import { deposits, previousBalances, rents } from '../db/schema'
import { FORBIDDEN } from '../lib/auth-messages'
import { monthLabel } from '../lib/format'
import { tellOwner, type EntryNoun } from './entry-notices'
import { UserError } from './errors'
import { memberIs, notify } from './notify'
import type { SessionUser } from './session'
import { assertCanManageMonth, assertOwnMembers, canManage } from './utils'

type ReviewableTable = typeof meals | typeof bazar | typeof expenses
type EntryTable = ReviewableTable | typeof deposits

const nounFor = (table: EntryTable): EntryNoun => (table === meals ? 'meals' : table === bazar ? 'bazar' : table === expenses ? 'bill' : 'deposit')

/** Whether a new bazar or bill counts at once or waits for the manager. The mess decides if members may add it at all. */
export function newEntryStatus(user: SessionUser, month: { managerId: number | null }, membersMayAdd: boolean): 'approved' | 'pending' {
  if (canManage(user, month)) return 'approved'
  if (!membersMayAdd) throw new UserError(FORBIDDEN)
  return user.mess.settings.approveMoney ? 'pending' : 'approved'
}

/** Finds a live entry and checks that the user may manage the open month it belongs to. */
export async function assertCanManageEntry(user: SessionUser, table: EntryTable, id: number) {
  const [entry] = await db
    .select()
    .from(table)
    .where(and(eq(table.id, id), isNull(table.deletedAt)))
    .limit(1)
  if (!entry) throw new UserError('This entry no longer exists.')
  const month = await assertCanManageMonth(user, entry.monthId)
  return { entry, month }
}

export function reviewFields(user: SessionUser, status: 'approved' | 'rejected') {
  return { status, approvedBy: user.memberId, approvedAt: new Date(), updatedBy: user.id }
}

export async function reviewEntry(user: SessionUser, table: ReviewableTable, id: number, status: 'approved' | 'rejected') {
  const { entry } = await assertCanManageEntry(user, table, id)
  await db
    .update(table)
    .set(reviewFields(user, status))
    .where(eq(table.id, id))
  // Approved meals are the normal case and happen daily, so only a rejection is news.
  if (table !== meals || status === 'rejected') await tellOwner(user, status === 'approved' ? 'Approved' : 'Rejected', nounFor(table), entry)
  return { success: true }
}

export async function softDeleteEntry(user: SessionUser, table: EntryTable, id: number) {
  const { entry } = await assertCanManageEntry(user, table, id)
  await db.update(table).set({ deletedAt: new Date(), deletedBy: user.id }).where(eq(table.id, id))
  await tellOwner(user, 'Deleted', nounFor(table), entry)
  return { success: true }
}

/** How many of the month's entries nobody has approved or rejected yet. */
export async function countWaiting(monthId: number): Promise<number> {
  const counts = await Promise.all(
    [meals, bazar, expenses].map((table) => db.$count(table, and(eq(table.monthId, monthId), eq(table.status, 'pending'), isNull(table.deletedAt)))),
  )
  return counts.reduce((sum, count) => sum + count, 0)
}

/** Whether anything in the month has a date of its own. */
export async function hasDatedEntries(monthId: number): Promise<boolean> {
  const counts = await Promise.all([meals, bazar, expenses, deposits].map((table) => db.$count(table, and(eq(table.monthId, monthId), isNull(table.deletedAt)))))
  return counts.some((count) => count > 0)
}

export type MemberAmount = { memberId: number; amount: number | null }

/** Rent and previous balances hold one amount per member per month. Null or 0 removes it. All or nothing. */
export async function setMemberAmounts(user: SessionUser, table: typeof rents | typeof previousBalances, monthId: number, entries: MemberAmount[]) {
  const month = await assertCanManageMonth(user, monthId)
  await assertOwnMembers(user, entries.map((e) => e.memberId))
  const changed: number[] = []
  await db.transaction(async (tx) => {
    for (const { memberId, amount: entered } of entries) {
      const amount = entered || null
      // Deleted rows are reused, because they can still block an insert.
      const [existing] = await tx
        .select({ id: table.id, amount: table.amount, deletedAt: table.deletedAt })
        .from(table)
        .where(and(eq(table.memberId, memberId), eq(table.monthId, monthId)))
        .orderBy(sql`${table.deletedAt} IS NOT NULL`)
        .limit(1)

      const before = existing && !existing.deletedAt ? Number(existing.amount) : null
      if (amount === before) continue
      changed.push(memberId)

      if (amount === null) {
        if (existing) await tx.update(table).set({ deletedAt: new Date(), deletedBy: user.id }).where(eq(table.id, existing.id))
      } else if (existing) {
        await tx.update(table).set({ amount: String(amount), updatedBy: user.id, deletedAt: null, deletedBy: null }).where(eq(table.id, existing.id))
      } else {
        await tx.insert(table).values({ memberId, monthId, amount: String(amount), createdBy: user.id })
      }
    }
  })

  if (changed.length > 0) {
    const what = table === rents ? 'rent' : 'previous due'
    await notify(user, memberIs(...changed), { body: `Updated your ${what} for ${monthLabel(month)}.`, page: '/balances', monthId })
  }
  return { success: true }
}
