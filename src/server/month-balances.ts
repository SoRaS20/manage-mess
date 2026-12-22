import { and, eq, isNull, notExists, sum } from 'drizzle-orm'
import { db } from '../db'
import { bazar, deposits, expenses, meals, members, months, monthSnapshots, previousBalances, rents } from '../db/schema'
import { mealTotal } from '../lib/meals'
import type { MealType } from '../lib/mess-settings'
import { calculateMonth, type MonthBalances } from './balance'
import type { SessionUser } from './session'
import { findMonth } from './utils'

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

async function mealsByMember(monthId: number, mealTypes: MealType[]): Promise<AmountByMember> {
  const rows = await db
    .select({ memberId: meals.memberId, counts: meals.counts })
    .from(meals)
    .where(and(eq(meals.monthId, monthId), eq(meals.status, 'approved'), isNull(meals.deletedAt)))
  const totals: AmountByMember = new Map()
  for (const row of rows) addTo(totals, row.memberId, mealTotal(row.counts, mealTypes))
  return totals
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

/** Works the month out from its entries, today's members and the mess's current settings. */
export async function calculateBalances(mess: SessionUser['mess'], monthId: number): Promise<MonthBalances> {
  const [allMembers, mealCounts, expense, bazarPaid, deposited, rent, previous] = await Promise.all([
    db.select().from(members).where(eq(members.messId, mess.id)).orderBy(members.name),
    mealsByMember(monthId, mess.settings.mealTypes),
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

  return calculateMonth(activity, expense.totals, mess.settings.billSplit)
}

async function findSnapshot(monthId: number) {
  const [snapshot] = await db.select().from(monthSnapshots).where(eq(monthSnapshots.monthId, monthId)).limit(1)
  return snapshot
}

async function saveSnapshot(mess: SessionUser['mess'], monthId: number) {
  await db
    .insert(monthSnapshots)
    .values({ monthId, balances: await calculateBalances(mess, monthId), mealTypes: mess.settings.mealTypes })
    .onConflictDoNothing()
}

async function loadSnapshot(mess: SessionUser['mess'], monthId: number) {
  const snapshot = await findSnapshot(monthId)
  if (snapshot) return snapshot

  // Closed before snapshots existed, so it is saved the first time someone looks.
  await saveSnapshot(mess, monthId)
  return findSnapshot(monthId)
}

/** Saves every closed month that has no snapshot yet. */
export async function saveClosedMonths(mess: SessionUser['mess']) {
  const saved = db.select().from(monthSnapshots).where(eq(monthSnapshots.monthId, months.id))
  const unsaved = await db.select({ id: months.id }).from(months).where(and(eq(months.messId, mess.id), eq(months.closed, true), isNull(months.deletedAt), notExists(saved)))
  for (const { id } of unsaved) await saveSnapshot(mess, id)
}

/** The only source of balances: every page reads from here. Closed months show what was saved, open ones are live. */
export async function loadMonthBalances(user: SessionUser, monthId: number) {
  const month = await findMonth(user, monthId)
  const snapshot = month.closed ? await loadSnapshot(user.mess, monthId) : undefined
  const balances = snapshot?.balances ?? (await calculateBalances(user.mess, monthId))
  return { month, savedAt: snapshot?.savedAt.toISOString() ?? null, ...balances }
}
