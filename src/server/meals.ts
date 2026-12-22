import { createServerFn } from '@tanstack/react-start'
import { eq, and, asc, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { meals } from '../db/schema'
import { FORBIDDEN } from '../lib/auth-messages'
import { reviewEntry, softDeleteEntry } from './entries'
import { requireUser } from './middleware'
import type { SessionUser } from './session'
import { assertCanManageMonth, assertMonthOpen, canManage, eachDayOfMonth, dailyCount, isPastDateStr } from './utils'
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
      dailyCount: dailyCount(r),
      status: r.status as 'pending' | 'approved' | 'rejected',
      approvedBy: r.approvedBy,
      approvedAt: r.approvedAt?.toISOString() ?? null,
      createdAt: r.createdAt?.toISOString(),
      updatedAt: r.updatedAt?.toISOString() ?? null,
      createdBy: r.createdBy,
      updatedBy: r.updatedBy,
    }))
  })

export const createMeal = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ memberId: id, monthId: id, recordDate: isoDate, ...counts })))
  .handler(async ({ data, context }) => {
    const month = await assertMonthOpen(data.monthId)
    // Without this, an entry could be pulled out of a closed month by naming an open one.
    if (!eachDayOfMonth(month.year, month.monthNo).includes(data.recordDate)) {
      throw new Error('That date is not in this month.')
    }
    const status = mealStatusFor(context.user, month, data)

    // Unique is on (member_id, record_date) — handle existing (including soft-deleted) by updating/undeleting
    const [existing] = await db
      .select()
      .from(meals)
      .where(and(eq(meals.memberId, data.memberId), eq(meals.recordDate, data.recordDate)))
      .limit(1)

    if (existing) {
      const [updated] = await db
        .update(meals)
        .set({
          monthId: data.monthId,
          breakfastCount: data.breakfastCount,
          lunchCount: data.lunchCount,
          dinnerCount: data.dinnerCount,
          status,
          updatedBy: context.user.id,
          deletedAt: null,
          deletedBy: null,
        })
        .where(eq(meals.id, existing.id))
        .returning()
      return updated
    }

    const [created] = await db
      .insert(meals)
      .values({
        memberId: data.memberId,
        monthId: data.monthId,
        recordDate: data.recordDate,
        breakfastCount: data.breakfastCount,
        lunchCount: data.lunchCount,
        dinnerCount: data.dinnerCount,
        status,
        createdBy: context.user.id,
      })
      .returning()
    return created
  })

export const updateMealSlot = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ mealId: id, slot: z.enum(['breakfast', 'lunch', 'dinner']), count: mealCount })))
  .handler(async ({ data, context }) => {
    const [meal] = await db.select().from(meals).where(and(eq(meals.id, data.mealId), isNull(meals.deletedAt))).limit(1)
    if (!meal) throw new Error('Meal not found')

    const month = await assertMonthOpen(meal.monthId)
    const status = mealStatusFor(context.user, month, meal)

    const field = data.slot === 'breakfast' ? 'breakfastCount' : data.slot === 'lunch' ? 'lunchCount' : 'dinnerCount'
    const [updated] = await db.update(meals).set({ [field]: data.count, status, updatedBy: context.user.id }).where(eq(meals.id, data.mealId)).returning()
    return updated
  })

export const approveMeal = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => reviewEntry(context.user, meals, data.id, 'approved'))

export const rejectMeal = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => reviewEntry(context.user, meals, data.id, 'rejected'))

export const deleteMeal = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => softDeleteEntry(context.user, meals, data.id))

export const generateMeals = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(monthInput)
  .handler(async ({ data, context }) => {
    const month = await assertCanManageMonth(context.user, data.monthId)

    const activeMembers = await db.query.members.findMany({
      where: (t, { and }) => and(eq(t.active, true), isNull(t.deletedAt)),
    })

    const days = eachDayOfMonth(month.year, month.monthNo)
    let created = 0

    for (const member of activeMembers) {
      for (const dateStr of days) {
        const existing = await db
          .select()
          .from(meals)
          .where(and(eq(meals.memberId, member.id), eq(meals.recordDate, dateStr)))
          .limit(1)
        if (existing.length === 0) {
          await db.insert(meals).values({
            memberId: member.id,
            monthId: data.monthId,
            recordDate: dateStr,
            breakfastCount: 0,
            lunchCount: 1,
            dinnerCount: 1,
            status: 'approved',
            createdBy: context.user.id,
          })
          created++
        } else if (existing[0].deletedAt) {
          // Restore soft-deleted meal (unique would block insert)
          await db
            .update(meals)
            .set({
              monthId: data.monthId,
              breakfastCount: 0,
              lunchCount: 1,
              dinnerCount: 1,
              status: 'approved',
              updatedBy: context.user.id,
              deletedAt: null,
              deletedBy: null,
            })
            .where(eq(meals.id, existing[0].id))
          created++
        }
      }
    }

    return { created }
  })
