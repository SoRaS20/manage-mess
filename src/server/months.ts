import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { members, months, monthSnapshots } from '../db/schema'
import { countWaiting } from './entries'
import { requireAdmin, requireUser } from './middleware'
import { calculateBalances } from './month-balances'
import { assertMonthOpen } from './utils'
import { id, idInput, input } from './validation'

const year = z.number().int().min(2000, 'Year must be 2000-2100').max(2100, 'Year must be 2000-2100')
const monthNo = z.number().int().min(1, 'Month must be 1-12').max(12, 'Month must be 1-12')

export const listMonths = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(() => ({}))
  .handler(async () => {
    return db.query.months.findMany({
      where: isNull(months.deletedAt),
      orderBy: [desc(months.year), desc(months.monthNo)],
      with: { manager: { columns: { id: true, name: true } } },
    })
  })

export const createMonth = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(input(z.object({ year, monthNo })))
  .handler(async ({ data, context }) => {
    const existing = await db
      .select()
      .from(months)
      .where(and(eq(months.year, data.year), eq(months.monthNo, data.monthNo), isNull(months.deletedAt)))
      .limit(1)
    if (existing.length > 0) return existing[0]

    const [created] = await db.insert(months).values({ year: data.year, monthNo: data.monthNo, createdBy: context.user.id }).returning()
    return created
  })

export const updateMonth = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(input(z.object({ id, year: year.optional(), monthNo: monthNo.optional() })))
  .handler(async ({ data, context }) => {
    const { id, ...fields } = data
    if (Object.keys(fields).length === 0) {
      const [row] = await db.select().from(months).where(eq(months.id, id)).limit(1)
      return row
    }
    const [updated] = await db.update(months).set({ ...fields, updatedBy: context.user.id }).where(eq(months.id, id)).returning()
    return updated
  })

/** Saves the balances and locks the month together, so a closed month always keeps its figures. */
export const closeMonth = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    await assertMonthOpen(data.id)
    const waiting = await countWaiting(data.id)
    if (waiting > 0) throw new Error(`${waiting} ${waiting === 1 ? 'entry is' : 'entries are'} still waiting. Approve or reject them before closing the month.`)

    const snapshot = { balances: await calculateBalances(data.id), savedAt: new Date(), savedBy: context.user.id }
    return db.transaction(async (tx) => {
      await tx
        .insert(monthSnapshots)
        .values({ monthId: data.id, ...snapshot })
        .onConflictDoUpdate({ target: monthSnapshots.monthId, set: snapshot })
      const [updated] = await tx.update(months).set({ closed: true, updatedBy: context.user.id }).where(eq(months.id, data.id)).returning()
      return updated
    })
  })

/** Drops the saved balances, so the month is worked out live again. */
export const reopenMonth = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    return db.transaction(async (tx) => {
      await tx.delete(monthSnapshots).where(eq(monthSnapshots.monthId, data.id))
      const [updated] = await tx.update(months).set({ closed: false, updatedBy: context.user.id }).where(eq(months.id, data.id)).returning()
      return updated
    })
  })

export const setManager = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(input(z.object({ monthId: id, memberId: id })))
  .handler(async ({ data, context }) => {
    const [month] = await db.select().from(months).where(eq(months.id, data.monthId)).limit(1)
    if (!month) throw new Error('Month not found')
    const [member] = await db.select().from(members).where(and(eq(members.id, data.memberId), isNull(members.deletedAt))).limit(1)
    if (!member) throw new Error('Member not found')
    const [updated] = await db.update(months).set({ managerId: data.memberId, updatedBy: context.user.id }).where(eq(months.id, data.monthId)).returning()
    return updated
  })

export const deleteMonth = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    await db.update(months).set({ deletedAt: new Date(), deletedBy: context.user.id }).where(eq(months.id, data.id))
    return { success: true }
  })
