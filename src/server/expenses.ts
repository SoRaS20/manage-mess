import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { expenses } from '../db/schema'
import { assertCanManageEntry, newEntryStatus, reviewEntry, softDeleteEntry } from './entries'
import { tellManagers, tellOwnerOfNewAmount } from './entry-notices'
import { UserError } from './errors'
import { requireUser } from './middleware'
import type { SessionUser } from './session'
import { assertDateInMonth, assertMonthOpen, assertOwnMembers } from './utils'
import { description, entryAmount, id, idInput, input, isoDate } from './validation'

const expenseFields = z.object({
  amount: entryAmount,
  description,
  category: z.string().max(20, 'Choose a category'),
  expenseType: z.enum(['regular', 'billable'], { message: 'Choose an expense type' }),
  expenseDate: isoDate,
  paidById: id.nullable(),
})

/** Categories and payers both come from the mess, so they can only be checked once the user is known. */
async function assertOwnDetails(user: SessionUser, { category, paidById }: { category?: string; paidById?: number | null }) {
  if (category !== undefined && !user.mess.settings.billCategories.some((c) => c.key === category)) throw new UserError('Choose a category')
  if (paidById) await assertOwnMembers(user, [paidById])
}

export const createExpense = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(expenseFields.extend({ monthId: id })))
  .handler(async ({ data, context }) => {
    const month = await assertMonthOpen(context.user, data.monthId)
    assertDateInMonth(month, data.expenseDate)
    await assertOwnDetails(context.user, data)
    const [created] = await db
      .insert(expenses)
      .values({
        monthId: data.monthId,
        amount: String(data.amount),
        description: data.description || null,
        category: data.category,
        expenseType: data.expenseType,
        expenseDate: data.expenseDate,
        paidById: data.paidById,
        status: newEntryStatus(context.user, month, context.user.mess.settings.membersAddBills),
        createdBy: context.user.id,
        // Production `expense.version` is BIGINT NOT NULL with no DB default,
        // so every insert must supply it explicitly (no DB change).
        version: 0,
      })
      .returning()
    await tellManagers(context.user, month, 'bill', created)
    return created
  })

export const updateExpense = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(expenseFields.partial().extend({ id })))
  .handler(async ({ data, context }) => {
    const { id, ...fields } = data
    const { entry: before, month } = await assertCanManageEntry(context.user, expenses, id)
    assertDateInMonth(month, fields.expenseDate)
    await assertOwnDetails(context.user, fields)

    const updateData: Record<string, unknown> = {}
    if (fields.amount !== undefined) updateData.amount = String(fields.amount)
    if (fields.description !== undefined) updateData.description = fields.description || null
    if (fields.category !== undefined) updateData.category = fields.category
    if (fields.expenseType !== undefined) updateData.expenseType = fields.expenseType
    if (fields.expenseDate !== undefined) updateData.expenseDate = fields.expenseDate
    if (fields.paidById !== undefined) updateData.paidById = fields.paidById
    updateData.updatedBy = context.user.id

    const [updated] = await db.update(expenses).set(updateData).where(eq(expenses.id, id)).returning()
    await tellOwnerOfNewAmount(context.user, 'bill', before, fields.amount)
    return updated
  })

export const approveExpense = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => reviewEntry(context.user, expenses, data.id, 'approved'))

export const rejectExpense = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => reviewEntry(context.user, expenses, data.id, 'rejected'))

export const deleteExpense = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => softDeleteEntry(context.user, expenses, data.id))
