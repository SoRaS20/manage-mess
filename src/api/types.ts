export type Member = {
  id: number
  name: string
  phone: string | null
  joinDate: string
  active: boolean
  banned: boolean
  userId: number | null
  user: { id: number; username: string; role: string } | null
  createdAt: string
  updatedAt: string | null
  createdBy: number | null
  updatedBy: number | null
}

export type Month = {
  id: number
  year: number
  monthNo: number
  closed: boolean
  managerId: number | null
  managerName?: string | null
  manager?: { id: number; name: string } | null
  createdAt: string
  updatedAt: string | null
  createdBy: number | null
  updatedBy: number | null
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner'

export type EntryStatus = 'pending' | 'approved' | 'rejected'

export type Meal = {
  id: number
  memberId: number
  memberName: string
  monthId: number
  recordDate: string
  breakfastCount: number
  lunchCount: number
  dinnerCount: number
  dailyCount: number
  status: EntryStatus
  approvedBy: number | null
  approvedAt: string | null
  createdAt: string
  updatedAt: string | null
  createdBy: number | null
  updatedBy: number | null
}

export type Bazar = {
  id: number
  memberId: number
  memberName: string
  monthId: number
  amount: number
  description: string | null
  bazarDate: string
  status: EntryStatus
  approvedBy: number | null
  approvedAt: string | null
  createdAt: string
  updatedAt: string | null
  createdBy: number | null
  updatedBy: number | null
}

export type ExpenseCategory = 'gas' | 'electricity' | 'water' | 'internet' | 'other'

export type ExpenseType = 'regular' | 'billable'

export type Expense = {
  id: number
  monthId: number
  amount: number
  description: string | null
  category: string
  expenseType: ExpenseType
  expenseDate: string
  paidById: number | null
  paidByName: string | null
  status: EntryStatus
  approvedBy: number | null
  approvedAt: string | null
  createdAt: string
  updatedAt: string | null
  createdBy: number | null
  updatedBy: number | null
}

export type Deposit = {
  id: number
  memberId: number
  memberName: string
  monthId: number
  amount: number
  depositDate: string
  description: string | null
  createdAt: string
  updatedAt: string | null
  createdBy: number | null
  updatedBy: number | null
}

export type Rent = {
  id: number
  memberId: number
  memberName: string
  monthId: number
  amount: number
  createdAt: string
  updatedAt: string | null
  createdBy: number | null
  updatedBy: number | null
}

export type PreviousBalance = {
  id: number
  memberId: number
  memberName: string
  monthId: number
  amount: number
  description: string | null
  createdAt: string
  updatedAt: string | null
  createdBy: number | null
  updatedBy: number | null
}

export type LedgerEntryType = 'bazar' | 'expense' | 'deposit' | 'rent' | 'previous_balance'

export type LedgerEntry = {
  type: LedgerEntryType
  id: number
  memberId?: number | null
  memberName?: string | null
  amount: number
  description?: string | null
  category?: string
  expenseType?: ExpenseType
  entryDate?: string | null
  status?: EntryStatus | null
  createdAt?: string | null
  updatedAt?: string | null
  createdBy?: number | null
  updatedBy?: number | null
}

// ---- payloads ----
export type MemberPayload = {
  name: string
  phone?: string
  joinDate: string
  active?: boolean
  banned?: boolean
  createAppUser?: boolean
  username?: string
  password?: string
}

export type MonthPayload = {
  year: number
  monthNo: number
}

export type MealTogglePayload = {
  slot: MealSlot
  on: boolean
}

export type MealFlagsPayload = {
  breakfastOn?: boolean
  lunchOn?: boolean
  dinnerOn?: boolean
}

export type MealPayload = {
  member: { id: number }
  month: { id: number }
  recordDate: string
  breakfastCount: number
  lunchCount: number
  dinnerCount: number
}

export type BazarPayload = {
  member: { id: number }
  month: { id: number }
  amount: number
  description?: string
  bazarDate: string
}

export type ExpensePayload = {
  month: { id: number }
  amount: number
  description?: string
  category: ExpenseCategory
  expenseType: ExpenseType
  expenseDate: string
  /** null clears the payer on update; undefined leaves it unchanged. */
  paidBy?: { id: number } | null
}

export type DepositPayload = {
  member: { id: number }
  month: { id: number }
  amount: number
  depositDate: string
  description?: string
}

export type RentPayload = {
  member: { id: number }
  month: { id: number }
  amount: number
}

export type PreviousBalancePayload = {
  member: { id: number }
  month: { id: number }
  amount: number
  description?: string
}
