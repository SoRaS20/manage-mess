import type { getAppOverview } from '@/server/admin'
import type { getLedgerByMonth } from '@/server/ledger'
import type { getMealsByMonth } from '@/server/meals'
import type { listMembers } from '@/server/members'
import type { listChats, listMessages } from '@/server/messages'
import type { listMonths } from '@/server/months'
import type { listNotifications, listSentNotices } from '@/server/notifications'
import type { getMonthlyReport } from '@/server/reports'

// Taken from the server functions, so these can't drift from what they return.
type Result<F extends (...args: never[]) => Promise<unknown>> = NonNullable<Awaited<ReturnType<F>>>

export type Member = Result<typeof listMembers>[number]
export type Month = Result<typeof listMonths>[number]
export type Meal = Result<typeof getMealsByMonth>[number]
export type LedgerEntry = Result<typeof getLedgerByMonth>[number]
export type LedgerEntryType = LedgerEntry['type']
export type MonthlyReport = Result<typeof getMonthlyReport>
export type MemberBalance = MonthlyReport['members'][number]

export type AppOverview = Result<typeof getAppOverview>

export type Notification = Result<typeof listNotifications>[number]
export type SentNotice = Result<typeof listSentNotices>[number]

export type Chat = Result<typeof listChats>[number]
export type Message = Result<typeof listMessages>['messages'][number]

export type ExpenseType = 'regular' | 'billable'

export type MemberPayload = {
  name: string
  phone?: string
  joinDate: string
  createAppUser?: boolean
  username?: string
  password?: string
}

/** Bazar, bills and deposits share one form. For a bill, the member is whoever paid it, or null for the mess fund. */
export type MoneyEntryInput = {
  type: 'bazar' | 'expense' | 'deposit'
  id?: number
  memberId: number | null
  amount: number
  date: string
  note: string
  /** A bill category's key. */
  category: string
  expenseType: ExpenseType
}
