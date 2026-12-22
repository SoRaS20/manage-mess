import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { expenses } from '../db/schema'
import { assertCanManageEntry, reviewEntry, softDeleteEntry } from './entries'
import { requireUser } from './middleware'
import { assertMonthOpen, canManage } from './utils'
import { amount, description, id, idInput, input, isoDate } from './validation'

const expenseFields = z.object({
  amount,
  description,
  category: z.enum(['gas', 'electricity', 'water', 'internet', 'other'], { message: 'Choose a category' }),
  expenseType: z.enum(['regular', 'billable'], { message: 'Choose an expense type' }),
  expenseDate: isoDate,
  paidById: id.nullable(),
})

export const createExpense = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(expenseFields.extend({ monthId: id })))
  .handler(async ({ data, context }) => {
    const month = await assertMonthOpen(data.monthId)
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
        // Entries from ordinary members wait for the manager.
        status: canManage(context.user, month) ? 'approved' : 'pending',
        createdBy: context.user.id,
        // Production `expense.version` is BIGINT NOT NULL with no DB default,
        // so every insert must supply it explicitly (no DB change).
        version: 0,
      })
      .returning()
    return created
  })

export const updateExpense = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(expenseFields.partial().extend({ id })))
  .handler(async ({ data, context }) => {
    const { id, ...fields } = data
    await assertCanManageEntry(context.user, expenses, id)

    const updateData: Record<string, unknown> = {}
    if (fields.amount !== undefined) updateData.amount = String(fields.amount)
    if (fields.description !== undefined) updateData.description = fields.description || null
    if (fields.category !== undefined) updateData.category = fields.category
    if (fields.expenseType !== undefined) updateData.expenseType = fields.expenseType
    if (fields.expenseDate !== undefined) updateData.expenseDate = fields.expenseDate
    if (fields.paidById !== undefined) updateData.paidById = fields.paidById
    updateData.updatedBy = context.user.id

    const [updated] = await db.update(expenses).set(updateData).where(eq(expenses.id, id)).returning()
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
