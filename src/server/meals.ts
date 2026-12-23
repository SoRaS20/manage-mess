import { createServerFn } from '@tanstack/react-start'
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { meals, members } from '../db/schema'
import { FORBIDDEN } from '../lib/auth-messages'
import { addDays, daysOf, todayIn } from '../lib/dates'
import { activeOnly, usualMeals, type MealCounts } from '../lib/meals'
import { reviewEntry, reviewFields } from './entries'
import { tellManagers } from './entry-notices'
import { UserError } from './errors'
import { requireUser } from './middleware'
import type { SessionUser } from './session'
import { assertCanManageMonth, assertMonthOpen, assertOwnMembers, canManage, findMonth } from './utils'
import { id, idInput, input, isoDate, monthInput } from './validation'

/** Managers can change any meal. Members can change only their own, as early as the mess asks, and it may then need approval. */
function mealStatusFor(user: SessionUser, month: { managerId: number | null }, meal: { memberId: number; recordDate: string }) {
  if (canManage(user, month)) return 'approved'
  if (user.memberId === null || user.memberId !== meal.memberId) throw new UserError(FORBIDDEN)

  const { mealNoticeDays, timeZone, approveMeals } = user.mess.settings
  if (meal.recordDate < addDays(todayIn(timeZone), mealNoticeDays)) {
    throw new UserError(
      mealNoticeDays === 0 ? 'Cannot change meals for past dates.' : `Meals have to be changed at least ${mealNoticeDays} ${mealNoticeDays === 1 ? 'day' : 'days'} ahead.`,
    )
  }
  return approveMeals ? 'pending' : 'approved'
}

/** Checks the counts against the mess's own meal types, and fills in 0 for any left out. */
function checkCounts(user: SessionUser, counts: MealCounts): MealCounts {
  const { mealTypes, maxPerMeal } = user.mess.settings
  for (const [key, count] of Object.entries(counts)) {
    if (!mealTypes.some((type) => type.key === key)) throw new UserError("This mess doesn't have that meal.")
    if (count > maxPerMeal) throw new UserError(`One person can have ${maxPerMeal} of each meal at most.`)
  }
  return { ...Object.fromEntries(activeOnly(mealTypes).map((type) => [type.key, 0])), ...counts }
}

export const getMealsByMonth = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(monthInput)
  .handler(async ({ data, context }) => {
    await findMonth(context.user, data.monthId)
    const rows = await db.query.meals.findMany({
      where: (t, { and }) => and(eq(t.monthId, data.monthId), isNull(t.deletedAt)),
      orderBy: [asc(meals.recordDate)],
      with: { member: { columns: { id: true, name: true } } },
    })
    return rows.map((r) => ({
      id: r.id,
      memberId: r.memberId,
      memberName: r.member.name,
      monthId: r.monthId,
      recordDate: r.recordDate,
      counts: r.counts,
      status: r.status as 'pending' | 'approved' | 'rejected',
      approvedBy: r.approvedBy,
      approvedAt: r.approvedAt?.toISOString() ?? null,
      createdAt: r.createdAt?.toISOString(),
      updatedAt: r.updatedAt?.toISOString() ?? null,
      createdBy: r.createdBy,
      updatedBy: r.updatedBy,
    }))
  })

type MealInput = { memberId: number; monthId: number; recordDate: string; counts: MealCounts }

/** A member has one meal row per date. Deleted rows are reused, because they can still block an insert. */
async function upsertMeal(user: SessionUser, status: 'approved' | 'pending', meal: MealInput) {
  const [existing] = await db
    .select({ id: meals.id })
    .from(meals)
    .where(and(eq(meals.memberId, meal.memberId), eq(meals.recordDate, meal.recordDate)))
    .orderBy(sql`${meals.deletedAt} IS NOT NULL`)
    .limit(1)

  const [saved] = existing
    ? await db.update(meals).set({ ...meal, status, updatedBy: user.id, deletedAt: null, deletedBy: null }).where(eq(meals.id, existing.id)).returning()
    : await db.insert(meals).values({ ...meal, status, createdBy: user.id }).returning()
  return saved
}

/** Without this, an entry could be pulled out of a closed month by naming an open one. */
function assertDateInMonth(month: { year: number; monthNo: number }, date: string) {
  if (!daysOf(month).includes(date)) throw new UserError('That date is not in this month.')
}

/** Sets a member's meals for one day, whether or not they had any. */
export const setMeal = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ memberId: id, monthId: id, recordDate: isoDate, counts: z.record(z.string(), z.number().int('Use whole numbers for meals').min(0, "Meals can't be negative")) })))
  .handler(async ({ data, context }) => {
    const month = await assertMonthOpen(context.user, data.monthId)
    await assertOwnMembers(context.user, [data.memberId])
    assertDateInMonth(month, data.recordDate)
    const saved = await upsertMeal(context.user, mealStatusFor(context.user, month, data), { ...data, counts: checkCounts(context.user, data.counts) })
    await tellManagers(context.user, month, 'meals', saved)
    return saved
  })

export const approveMeal = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => reviewEntry(context.user, meals, data.id, 'approved'))

export const rejectMeal = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => reviewEntry(context.user, meals, data.id, 'rejected'))

/** Approves every meal still waiting in the month. */
export const approvePendingMeals = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(monthInput)
  .handler(async ({ data, context }) => {
    await assertCanManageMonth(context.user, data.monthId)
    const approved = await db
      .update(meals)
      .set(reviewFields(context.user, 'approved'))
      .where(and(eq(meals.monthId, data.monthId), eq(meals.status, 'pending'), isNull(meals.deletedAt)))
      .returning({ id: meals.id })
    return { count: approved.length }
  })

/** Adds meals for active members who have none on the day: the mess's usual ones, or a copy of another day. */
export const fillDayMeals = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ monthId: id, recordDate: isoDate, copyFrom: isoDate.optional() })))
  .handler(async ({ data, context }) => {
    const month = await assertCanManageMonth(context.user, data.monthId)
    assertDateInMonth(month, data.recordDate)

    const active = await db
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.messId, context.user.mess.id), eq(members.active, true), eq(members.banned, false), isNull(members.deletedAt)))
    const activeIds = active.map((m) => m.id)
    const mealsOn = (date: string) => db.select().from(meals).where(and(inArray(meals.memberId, activeIds), eq(meals.recordDate, date), isNull(meals.deletedAt)))
    const [existing, source] = await Promise.all([mealsOn(data.recordDate), data.copyFrom ? mealsOn(data.copyFrom) : []])

    const alreadySet = new Set(existing.map((m) => m.memberId))
    const sourceByMember = new Map(source.map((m) => [m.memberId, m.counts]))
    const usual = usualMeals(context.user.mess.settings)
    let count = 0
    for (const memberId of activeIds) {
      const counts = data.copyFrom ? sourceByMember.get(memberId) : usual
      if (alreadySet.has(memberId) || !counts) continue
      await upsertMeal(context.user, 'approved', {
        memberId,
        monthId: data.monthId,
        recordDate: data.recordDate,
        counts,
      })
      count++
    }
    return { count }
  })
