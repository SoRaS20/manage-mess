import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { bazar } from '../db/schema'
import { assertCanManageEntry, newEntryStatus, reviewEntry, softDeleteEntry } from './entries'
import { tellManagers, tellOwnerOfNewAmount } from './entry-notices'
import { requireUser } from './middleware'
import { assertDateInMonth, assertMonthOpen, assertOwnMembers } from './utils'
import { description, entryAmount, id, idInput, input, isoDate } from './validation'

const bazarFields = z.object({ memberId: id, amount: entryAmount, description, bazarDate: isoDate })

export const createBazar = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(bazarFields.extend({ monthId: id })))
  .handler(async ({ data, context }) => {
    const month = await assertMonthOpen(context.user, data.monthId)
    assertDateInMonth(month, data.bazarDate)
    await assertOwnMembers(context.user, [data.memberId])
    const [created] = await db
      .insert(bazar)
      .values({
        memberId: data.memberId,
        monthId: data.monthId,
        amount: String(data.amount),
        description: data.description || null,
        bazarDate: data.bazarDate,
        status: newEntryStatus(context.user, month, context.user.mess.settings.membersAddBazar),
        createdBy: context.user.id,
      })
      .returning()
    await tellManagers(context.user, month, 'bazar', created)
    return created
  })

export const updateBazar = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(bazarFields.partial().extend({ id })))
  .handler(async ({ data, context }) => {
    const { id, ...fields } = data
    const { entry: before, month } = await assertCanManageEntry(context.user, bazar, id)
    assertDateInMonth(month, fields.bazarDate)
    if (fields.memberId !== undefined) await assertOwnMembers(context.user, [fields.memberId])

    const updateData: Record<string, unknown> = {}
    if (fields.memberId !== undefined) updateData.memberId = fields.memberId
    if (fields.amount !== undefined) updateData.amount = String(fields.amount)
    if (fields.description !== undefined) updateData.description = fields.description || null
    if (fields.bazarDate !== undefined) updateData.bazarDate = fields.bazarDate
    updateData.updatedBy = context.user.id

    const [updated] = await db.update(bazar).set(updateData).where(eq(bazar.id, id)).returning()
    await tellOwnerOfNewAmount(context.user, 'bazar', before, fields.amount)
    return updated
  })

export const approveBazar = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => reviewEntry(context.user, bazar, data.id, 'approved'))

export const rejectBazar = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => reviewEntry(context.user, bazar, data.id, 'rejected'))

export const deleteBazar = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => softDeleteEntry(context.user, bazar, data.id))
