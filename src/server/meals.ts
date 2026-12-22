import { createServerFn } from '@tanstack/react-start'
import { eq, and, asc, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { meals, members } from '../db/schema'
import { FORBIDDEN } from '../lib/auth-messages'
import { mealTotal } from '../lib/meals'
import { reviewEntry, reviewFields } from './entries'
import { requireUser } from './middleware'
import type { SessionUser } from './session'
import { assertCanManageMonth, assertMonthOpen, canManage, eachDayOfMonth, isPastDateStr } from './utils'
import { id, idInput, input, isoDate, mealCount, monthInput } from './validation'

const counts = { breakfastCount: mealCount, lunchCount: mealCount, dinnerCount: mealCount }

/** Managers can change any meal. Members can change only their own, from today on, and it then waits for approval. */
function mealStatusFor(user: SessionUser, month: { managerId: number | null }, meal: { memberId: number; recordDate: string }) {
  if (canManage(user, month)) return 'approved'
  if (user.memberId === null || user.memberId !== meal.memberId) throw new Error(FORBIDDEN)
  if (isPastDateStr(meal.recordDate)) throw new Error('Cannot change meals for past dates.')
  return 'pending'
}

export const getMealsByMonth = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(monthInput)
  .handler(async ({ data }) => {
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
      breakfastCount: r.breakfastCount,
      lunchCount: r.lunchCount,
      dinnerCount: r.dinnerCount,
      dailyCount: mealTotal(r),
      status: r.status as 'pending' | 'approved' | 'rejected',
      approvedBy: r.approvedBy,
      approvedAt: r.approvedAt?.toISOString() ?? null,
      createdAt: r.createdAt?.toISOString(),
      updatedAt: r.updatedAt?.toISOString() ?? null,
      createdBy: r.createdBy,
      updatedBy: r.updatedBy,
    }))
  })

type MealInput = { memberId: number; monthId: number; recordDate: string; breakfastCount: number; lunchCount: number; dinnerCount: number }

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
  if (!eachDayOfMonth(month.year, month.monthNo).includes(date)) throw new Error('That date is not in this month.')
}

/** Sets a member's meals for one day, whether or not they had any. */
export const setMeal = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ memberId: id, monthId: id, recordDate: isoDate, ...counts })))
  .handler(async ({ data, context }) => {
    const month = await assertMonthOpen(data.monthId)
    assertDateInMonth(month, data.recordDate)
    return upsertMeal(context.user, mealStatusFor(context.user, month, data), data)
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

/** Adds meals for active members who have none on the day: lunch and dinner, or a copy of the day before. */
export const fillDayMeals = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ monthId: id, recordDate: isoDate, copyFrom: isoDate.optional() })))
  .handler(async ({ data, context }) => {
    const month = await assertCanManageMonth(context.user, data.monthId)
    assertDateInMonth(month, data.recordDate)

    const mealsOn = (date: string) => db.select().from(meals).where(and(eq(meals.recordDate, date), isNull(meals.deletedAt)))
    const [active, existing, source] = await Promise.all([
      db.select({ id: members.id }).from(members).where(and(eq(members.active, true), eq(members.banned, false), isNull(members.deletedAt))),
      mealsOn(data.recordDate),
      data.copyFrom ? mealsOn(data.copyFrom) : [],
    ])

    const alreadySet = new Set(existing.map((m) => m.memberId))
    const sourceByMember = new Map(source.map((m) => [m.memberId, m]))
    let count = 0
    for (const { id: memberId } of active) {
      const from = data.copyFrom ? sourceByMember.get(memberId) : { breakfastCount: 0, lunchCount: 1, dinnerCount: 1 }
      if (alreadySet.has(memberId) || !from) continue
      await upsertMeal(context.user, 'approved', {
        memberId,
        monthId: data.monthId,
        recordDate: data.recordDate,
        breakfastCount: from.breakfastCount,
        lunchCount: from.lunchCount,
        dinnerCount: from.dinnerCount,
      })
      count++
    }
    return { count }
  })
