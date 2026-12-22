import { and, eq, isNull } from 'drizzle-orm'
import { db } from '../db'
import type { bazar, deposits, expenses, meals, previousBalances, rents } from '../db/schema'
import type { SessionUser } from './session'
import { assertCanManageMonth } from './utils'

type ReviewableTable = typeof meals | typeof bazar | typeof expenses
type EntryTable = ReviewableTable | typeof deposits | typeof rents | typeof previousBalances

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

export async function reviewEntry(user: SessionUser, table: ReviewableTable, id: number, status: 'approved' | 'rejected') {
  await assertCanManageEntry(user, table, id)
  await db
    .update(table)
    .set({ status, approvedBy: user.memberId, approvedAt: new Date(), updatedBy: user.id })
    .where(eq(table.id, id))
  return { success: true }
}

export async function softDeleteEntry(user: SessionUser, table: EntryTable, id: number) {
  await assertCanManageEntry(user, table, id)
  await db.update(table).set({ deletedAt: new Date(), deletedBy: user.id }).where(eq(table.id, id))
  return { success: true }
}
