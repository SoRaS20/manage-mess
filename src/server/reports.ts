import { createServerFn } from '@tanstack/react-start'
import { eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { requireUser } from './middleware'
import { loadMonthBalances } from './month-balances'
import { dailyCount } from './utils'
import { id, input, isoDate, monthInput } from './validation'

export const getMonthlyReport = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(monthInput)
  .handler(({ data }) => loadMonthBalances(data.monthId))

export const getDailyReport = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(input(z.object({ monthId: id, date: isoDate })))
  .handler(async ({ data }) => {
    const dayMeals = await db.query.meals.findMany({
      where: (t, { and }) => and(eq(t.monthId, data.monthId), eq(t.recordDate, data.date), eq(t.status, 'approved'), isNull(t.deletedAt)),
      with: { member: { columns: { id: true, name: true } } },
    })

    const memberRows = dayMeals.map((r) => ({
      memberId: r.memberId,
      memberName: r.member.name,
      breakfastCount: r.breakfastCount,
      lunchCount: r.lunchCount,
      dinnerCount: r.dinnerCount,
      dailyCount: dailyCount(r),
    }))

    const totalMeals = memberRows.reduce((s, r) => s + r.dailyCount, 0)

    const monthBazar = await db.query.bazar.findMany({
      where: (t, { and }) => and(eq(t.monthId, data.monthId), eq(t.status, 'approved'), isNull(t.deletedAt)),
    })
    const bazarThatDay = monthBazar
      .filter((b) => b.bazarDate === data.date)
      .reduce((s, b) => s + Number(b.amount), 0)

    const monthExpenses = await db.query.expenses.findMany({
      where: (t, { and }) => and(eq(t.monthId, data.monthId), eq(t.status, 'approved'), isNull(t.deletedAt)),
    })
    const expensesThatDay = monthExpenses
      .filter((e) => e.expenseDate === data.date)
      .reduce((s, e) => s + Number(e.amount), 0)

    return {
      date: data.date,
      monthId: data.monthId,
      members: memberRows,
      dayTotals: { totalMeals, bazarThatDay, expensesThatDay },
    }
  })

export const getMemberReport = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(input(z.object({ memberId: id, monthId: id })))
  .handler(async ({ data }) => {
    const balances = await loadMonthBalances(data.monthId)
    if (!balances) return null

    const memberMeals = await db.query.meals.findMany({
      orderBy: (t, { asc }) => asc(t.recordDate),
      where: (t, { and }) => and(eq(t.memberId, data.memberId), eq(t.monthId, data.monthId), eq(t.status, 'approved'), isNull(t.deletedAt)),
    })

    return {
      mealsByDay: memberMeals.map((r) => ({ date: r.recordDate, dailyCount: dailyCount(r) })),
      // Null for someone who left and has nothing recorded this month.
      balance: balances.members.find((m) => m.memberId === data.memberId) ?? null,
    }
  })
