import { and, eq, isNull, sql } from 'drizzle-orm'
import { db } from '../db'
import { bazar, expenses, meals } from '../db/schema'
import type { deposits, previousBalances, rents } from '../db/schema'
import { FORBIDDEN } from '../lib/auth-messages'
import type { SessionUser } from './session'
import { assertCanManageMonth, assertOwnMembers, canManage } from './utils'

type ReviewableTable = typeof meals | typeof bazar | typeof expenses
type EntryTable = ReviewableTable | typeof deposits | typeof rents | typeof previousBalances

/** Whether a new bazar or bill counts at once or waits for the manager. The mess decides if members may add it at all. */
export function newEntryStatus(user: SessionUser, month: { managerId: number | null }, membersMayAdd: boolean): 'approved' | 'pending' {
  if (canManage(user, month)) return 'approved'
  if (!membersMayAdd) throw new Error(FORBIDDEN)
  return user.mess.settings.approveMoney ? 'pending' : 'approved'
}

/** Finds a live entry and checks that the user may manage the open month it belongs to. */
export async function assertCanManageEntry(user: SessionUser, table: EntryTable, id: number) {
  const [entry] = await db
    .select({ monthId: table.monthId })
    .from(table)
    .where(and(eq(table.id, id), isNull(table.deletedAt)))
    .limit(1)
  if (!entry) throw new Error('This entry no longer exists.')
  await assertCanManageMonth(user, entry.monthId)
  return entry
}

export function reviewFields(user: SessionUser, status: 'approved' | 'rejected') {
  return { status, approvedBy: user.memberId, approvedAt: new Date(), updatedBy: user.id }
}

export async function reviewEntry(user: SessionUser, table: ReviewableTable, id: number, status: 'approved' | 'rejected') {
  await assertCanManageEntry(user, table, id)
  await db
    .update(table)
    .set(reviewFields(user, status))
    .where(eq(table.id, id))
  return { success: true }
}

export async function softDeleteEntry(user: SessionUser, table: EntryTable, id: number) {
  await assertCanManageEntry(user, table, id)
  await db.update(table).set({ deletedAt: new Date(), deletedBy: user.id }).where(eq(table.id, id))
  return { success: true }
}

/** How many of the month's entries nobody has approved or rejected yet. */
export async function countWaiting(monthId: number): Promise<number> {
  const counts = await Promise.all(
    [meals, bazar, expenses].map((table) => db.$count(table, and(eq(table.monthId, monthId), eq(table.status, 'pending'), isNull(table.deletedAt)))),
  )
  return counts.reduce((sum, count) => sum + count, 0)
}

export type MemberAmount = { memberId: number; amount: number | null }

/** Rent and previous balances hold one amount per member per month. Null removes it. All or nothing. */
export async function setMemberAmounts(user: SessionUser, table: typeof rents | typeof previousBalances, monthId: number, entries: MemberAmount[]) {
  await assertCanManageMonth(user, monthId)
  await assertOwnMembers(user, entries.map((e) => e.memberId))
  await db.transaction(async (tx) => {
    for (const { memberId, amount } of entries) {
      // Deleted rows are reused, because they can still block an insert.
      const [existing] = await tx
        .select({ id: table.id })
        .from(table)
        .where(and(eq(table.memberId, memberId), eq(table.monthId, monthId)))
        .orderBy(sql`${table.deletedAt} IS NOT NULL`)
        .limit(1)

      if (amount === null) {
        if (existing) await tx.update(table).set({ deletedAt: new Date(), deletedBy: user.id }).where(eq(table.id, existing.id))
      } else if (existing) {
        await tx.update(table).set({ amount: String(amount), updatedBy: user.id, deletedAt: null, deletedBy: null }).where(eq(table.id, existing.id))
      } else {
        await tx.insert(table).values({ memberId, monthId, amount: String(amount), createdBy: user.id })
      }
    }
  })
  return { success: true }
}
