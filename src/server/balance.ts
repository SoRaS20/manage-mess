import type { BillSplit } from '../lib/mess-settings'

/**
 * The month's money math. It has no database code, so it can be tested directly.
 *
 * Net due = everything charged to a member - everything they already paid.
 * Positive means they owe the mess. Negative means the mess owes them.
 */

export type MemberActivity = {
  memberId: number
  memberName: string
  /** Currently in the mess, so they share expenses even without eating. */
  active: boolean
  meals: number
  rent: number
  previousBalance: number
  bazarContribution: number
  expenseContribution: number
  deposit: number
}

const TOTAL_FIELDS = [
  'meals',
  'mealCost',
  'regularShare',
  'billableShare',
  'expenseShare',
  'rent',
  'previousBalance',
  'totalCharges',
  'bazarContribution',
  'expenseContribution',
  'deposit',
  'totalPaid',
  'netDue',
] as const

export function round2(n: number): number {
  return Math.round(n * 100) / 100 + 0 // "+ 0" turns -0 into 0
}

function sumOf<K extends string>(rows: Array<Record<K, number>>, field: K): number {
  return round2(rows.reduce((sum, row) => sum + row[field], 0))
}

/** Someone who left still shares the month's expenses if they ate during it. */
const sharesExpenses = (m: MemberActivity) => m.active || m.meals > 0

/** Current members, plus anyone else with meals or money in the month. */
const belongsToMonth = (m: MemberActivity) =>
  m.active || [m.meals, m.rent, m.previousBalance, m.bazarContribution, m.expenseContribution, m.deposit].some((n) => n !== 0)

const EQUAL_SPLIT: BillSplit = { regular: 'equal', billable: 'equal' }

export function calculateMonth(activity: MemberActivity[], expenses: { regular: number; billable: number }, billSplit = EQUAL_SPLIT) {
  const totalMeals = sumOf(activity, 'meals')
  const totalBazar = sumOf(activity, 'bazarContribution')
  const costPerMeal = totalMeals > 0 ? totalBazar / totalMeals : 0

  // Everyone who is charged a share is counted here, so the shares add up to the expenses.
  const sharingCount = activity.filter(sharesExpenses).length
  // With no meals to go by, everyone pays the same.
  const split: BillSplit = totalMeals > 0 ? billSplit : EQUAL_SPLIT
  const shareOf = (kind: keyof BillSplit, m: MemberActivity) => {
    if (split[kind] === 'meals') return round2((expenses[kind] * m.meals) / totalMeals)
    return sharesExpenses(m) ? round2(expenses[kind] / sharingCount) : 0
  }

  const members = activity.filter(belongsToMonth).map((m) => {
    const mealCost = round2(m.meals * costPerMeal)
    const regularShare = shareOf('regular', m)
    const billableShare = shareOf('billable', m)
    const expenseShare = round2(regularShare + billableShare)
    const totalCharges = round2(mealCost + expenseShare + m.rent + m.previousBalance)
    const totalPaid = round2(m.bazarContribution + m.expenseContribution + m.deposit)

    return {
      ...m,
      mealCost,
      regularShare,
      billableShare,
      expenseShare,
      totalCharges,
      totalPaid,
      netDue: round2(totalCharges - totalPaid),
    }
  })

  const totals = Object.fromEntries(TOTAL_FIELDS.map((field) => [field, sumOf(members, field)])) as Record<
    (typeof TOTAL_FIELDS)[number],
    number
  >

  return {
    summary: {
      memberCount: activity.filter((m) => m.active).length,
      sharingCount,
      totalMeals,
      totalBazar,
      mealRate: round2(costPerMeal),
      totalExpenses: round2(expenses.regular + expenses.billable),
      totalRegularExpenses: round2(expenses.regular),
      totalBillableExpenses: round2(expenses.billable),
      totalDeposits: totals.deposit,
      totalPreviousBalances: totals.previousBalance,
      billSplit: split,
    },
    members,
    totals,
  }
}

/** Saved as is when a month closes, so removing or renaming a field also affects months already saved. */
export type MonthBalances = ReturnType<typeof calculateMonth>
