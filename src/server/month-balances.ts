import { and, eq, isNull, sum } from 'drizzle-orm'
import { db } from '../db'
import { bazar, deposits, expenses, meals, members, months, previousBalances, rents } from '../db/schema'
import { calculateMonth } from './balance'
import { dailyCount } from './utils'

type AmountTable = typeof bazar | typeof deposits | typeof rents | typeof previousBalances
type AmountByMember = Map<number, number>

const addTo = (totals: AmountByMember, memberId: number, amount: number) => totals.set(memberId, (totals.get(memberId) ?? 0) + amount)

async function amountByMember(table: AmountTable, monthId: number): Promise<AmountByMember> {
  const rows = await db
    .select({ memberId: table.memberId, total: sum(table.amount) })
    .from(table)
    .where(and(eq(table.monthId, monthId), isNull(table.deletedAt), 'status' in table ? eq(table.status, 'approved') : undefined))
    .groupBy(table.memberId)
  return new Map(rows.map((r) => [r.memberId, Number(r.total)]))
}

async function mealsByMember(monthId: number): Promise<AmountByMember> {
  const rows = await db
    .select({
      memberId: meals.memberId,
      breakfastCount: sum(meals.breakfastCount).mapWith(Number),
      lunchCount: sum(meals.lunchCount).mapWith(Number),
      dinnerCount: sum(meals.dinnerCount).mapWith(Number),
    })
    .from(meals)
    .where(and(eq(meals.monthId, monthId), eq(meals.status, 'approved'), isNull(meals.deletedAt)))
    .groupBy(meals.memberId)
  return new Map(rows.map((r) => [r.memberId, dailyCount(r)]))
}

async function expenseTotals(monthId: number) {
  const rows = await db
    .select({ paidById: expenses.paidById, expenseType: expenses.expenseType, total: sum(expenses.amount) })
    .from(expenses)
    .where(and(eq(expenses.monthId, monthId), eq(expenses.status, 'approved'), isNull(expenses.deletedAt)))
    .groupBy(expenses.paidById, expenses.expenseType)

  const totals = { regular: 0, billable: 0 }
  const paidBy: AmountByMember = new Map()
  for (const row of rows) {
    const amount = Number(row.total)
    totals[row.expenseType === 'regular' ? 'regular' : 'billable'] += amount
    if (row.paidById !== null) addTo(paidBy, row.paidById, amount)
  }
  return { totals, paidBy }
}

/** The only source of balances: the dashboard and every report read from here. */
export async function loadMonthBalances(monthId: number) {
  const [month] = await db.select().from(months).where(and(eq(months.id, monthId), isNull(months.deletedAt))).limit(1)
  if (!month) return null

  const [allMembers, mealCounts, expense, bazarPaid, deposited, rent, previous] = await Promise.all([
    db.select().from(members).orderBy(members.name),
    mealsByMember(monthId),
    expenseTotals(monthId),
    amountByMember(bazar, monthId),
    amountByMember(deposits, monthId),
    amountByMember(rents, monthId),
    amountByMember(previousBalances, monthId),
  ])

  const activity = allMembers.map((m) => ({
    memberId: m.id,
    memberName: m.name,
    active: m.active && !m.banned && m.deletedAt === null,
    meals: mealCounts.get(m.id) ?? 0,
    rent: rent.get(m.id) ?? 0,
    previousBalance: previous.get(m.id) ?? 0,
    bazarContribution: bazarPaid.get(m.id) ?? 0,
    expenseContribution: expense.paidBy.get(m.id) ?? 0,
    deposit: deposited.get(m.id) ?? 0,
  }))

  return { month, ...calculateMonth(activity, expense.totals) }
}
