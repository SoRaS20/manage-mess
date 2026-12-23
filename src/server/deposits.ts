import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { deposits } from '../db/schema'
import { assertCanManageEntry, softDeleteEntry } from './entries'
import { tellOwner, tellOwnerOfNewAmount } from './entry-notices'
import { requireUser } from './middleware'
import { assertCanManageMonth, assertDateInMonth, assertOwnMembers } from './utils'
import { description, entryAmount, id, idInput, input, isoDate } from './validation'

const depositFields = z.object({ memberId: id, amount: entryAmount, description, depositDate: isoDate })

export const createDeposit = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(depositFields.extend({ monthId: id })))
  .handler(async ({ data, context }) => {
    const month = await assertCanManageMonth(context.user, data.monthId)
    assertDateInMonth(month, data.depositDate)
    await assertOwnMembers(context.user, [data.memberId])
    const [created] = await db
      .insert(deposits)
      .values({
        memberId: data.memberId,
        monthId: data.monthId,
        amount: String(data.amount),
        depositDate: data.depositDate,
        description: data.description || null,
        createdBy: context.user.id,
        // Production `deposit.version` is BIGINT NOT NULL with no DB default,
        // so every insert must supply it explicitly (no DB change).
        version: 0,
      })
      .returning()
    await tellOwner(context.user, 'Recorded', 'deposit', created)
    return created
  })

export const updateDeposit = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(depositFields.partial().extend({ id })))
  .handler(async ({ data, context }) => {
    const { id, ...fields } = data
    const { entry: before, month } = await assertCanManageEntry(context.user, deposits, id)
    assertDateInMonth(month, fields.depositDate)
    if (fields.memberId !== undefined) await assertOwnMembers(context.user, [fields.memberId])

    const updateData: Record<string, unknown> = {}
    if (fields.memberId !== undefined) updateData.memberId = fields.memberId
    if (fields.amount !== undefined) updateData.amount = String(fields.amount)
    if (fields.depositDate !== undefined) updateData.depositDate = fields.depositDate
    if (fields.description !== undefined) updateData.description = fields.description || null
    updateData.updatedBy = context.user.id

    const [updated] = await db.update(deposits).set(updateData).where(eq(deposits.id, id)).returning()
    await tellOwnerOfNewAmount(context.user, 'deposit', before, fields.amount)
    return updated
  })

export const deleteDeposit = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => softDeleteEntry(context.user, deposits, data.id))
