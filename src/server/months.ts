import { createServerFn } from '@tanstack/react-start'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { months, monthSnapshots } from '../db/schema'
import { monthLabel } from '../lib/format'
import { countWaiting, hasDatedEntries } from './entries'
import { UserError } from './errors'
import { requireAdmin, requireUser } from './middleware'
import { calculateBalances } from './month-balances'
import { everyone, memberIs, notify } from './notify'
import { assertMonthOpen, assertOwnMembers, findMonth } from './utils'
import { id, idInput, input } from './validation'

const year = z.number().int().min(2000, 'Year must be 2000-2100').max(2100, 'Year must be 2000-2100')
const monthNo = z.number().int().min(1, 'Month must be 1-12').max(12, 'Month must be 1-12')

export const listMonths = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(() => ({}))
  .handler(async ({ context }) => {
    const rows = await db.query.months.findMany({
      where: and(eq(months.messId, context.user.mess.id), isNull(months.deletedAt)),
      orderBy: [desc(months.year), desc(months.monthNo)],
      with: { manager: { columns: { id: true, name: true } }, snapshot: { columns: { mealTypes: true } } },
    })
    // Set only for closed months, which keep the meal types they closed with.
    return rows.map(({ snapshot, ...month }) => ({ ...month, mealTypes: month.closed ? (snapshot?.mealTypes ?? null) : null }))
  })

export const createMonth = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(input(z.object({ year, monthNo })))
  .handler(async ({ data, context }) => {
    const existing = await db
      .select()
      .from(months)
      .where(and(eq(months.messId, context.user.mess.id), eq(months.year, data.year), eq(months.monthNo, data.monthNo), isNull(months.deletedAt)))
      .limit(1)
    if (existing.length > 0) return existing[0]

    const [created] = await db.insert(months).values({ messId: context.user.mess.id, year: data.year, monthNo: data.monthNo, createdBy: context.user.id }).returning()
    return created
  })

export const updateMonth = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(input(z.object({ id, year: year.optional(), monthNo: monthNo.optional() })))
  .handler(async ({ data, context }) => {
    const { id, ...fields } = data
    const month = await findMonth(context.user, id)
    const moves = (fields.year ?? month.year) !== month.year || (fields.monthNo ?? month.monthNo) !== month.monthNo
    if (!moves) return month
    if (await hasDatedEntries(id)) throw new UserError(`${monthLabel(month)} already has entries, so it can't become another month. Start a new month instead.`)
    const [updated] = await db.update(months).set({ ...fields, updatedBy: context.user.id }).where(eq(months.id, id)).returning()
    return updated
  })

/** Saves the balances and locks the month together, so a closed month always keeps its figures. */
export const closeMonth = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    const month = await assertMonthOpen(context.user, data.id)
    const waiting = await countWaiting(data.id)
    if (waiting > 0) throw new UserError(`${waiting} ${waiting === 1 ? 'entry is' : 'entries are'} still waiting. Approve or reject them before closing the month.`)

    const { mess } = context.user
    const snapshot = {
      balances: await calculateBalances(mess, data.id),
      mealTypes: mess.settings.mealTypes,
      savedAt: new Date(),
      savedBy: context.user.id,
    }
    const closed = await db.transaction(async (tx) => {
      await tx
        .insert(monthSnapshots)
        .values({ monthId: data.id, ...snapshot })
        .onConflictDoUpdate({ target: monthSnapshots.monthId, set: snapshot })
      const [updated] = await tx.update(months).set({ closed: true, updatedBy: context.user.id }).where(eq(months.id, data.id)).returning()
      return updated
    })
    await notify(context.user, everyone, { body: `Closed ${monthLabel(month)}. Your final balance is ready.`, page: '/balances', monthId: month.id })
    return closed
  })

/** Drops the saved balances, so the month is worked out live again. */
export const reopenMonth = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    const month = await findMonth(context.user, data.id)
    const reopened = await db.transaction(async (tx) => {
      await tx.delete(monthSnapshots).where(eq(monthSnapshots.monthId, data.id))
      const [updated] = await tx.update(months).set({ closed: false, updatedBy: context.user.id }).where(eq(months.id, data.id)).returning()
      return updated
    })
    await notify(context.user, everyone, { body: `Reopened ${monthLabel(month)}, so its balances may change.`, page: '/balances', monthId: month.id })
    return reopened
  })

export const setManager = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(input(z.object({ monthId: id, memberId: id })))
  .handler(async ({ data, context }) => {
    const month = await findMonth(context.user, data.monthId)
    await assertOwnMembers(context.user, [data.memberId])
    const [updated] = await db.update(months).set({ managerId: data.memberId, updatedBy: context.user.id }).where(eq(months.id, data.monthId)).returning()
    if (month.managerId !== data.memberId) {
      await notify(context.user, memberIs(data.memberId), { body: `Made you the manager for ${monthLabel(month)}. You approve entries and record payments.`, page: '/', monthId: month.id })
    }
    return updated
  })

export const deleteMonth = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    const month = await findMonth(context.user, data.id)
    await db.update(months).set({ deletedAt: new Date(), deletedBy: context.user.id }).where(eq(months.id, data.id))
    await notify(context.user, everyone, { body: `Deleted ${monthLabel(month)} and everything in it.` })
    return { success: true }
  })
