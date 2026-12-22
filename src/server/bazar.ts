import { createServerFn } from '@tanstack/react-start'
import { eq, asc, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { bazar } from '../db/schema'
import { assertCanManageEntry, reviewEntry, softDeleteEntry } from './entries'
import { requireUser } from './middleware'
import { assertMonthOpen, canManage } from './utils'
import { amount, description, id, idInput, input, isoDate, monthInput } from './validation'

const bazarFields = z.object({ memberId: id, amount, description, bazarDate: isoDate })

export const listBazarByMonth = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(monthInput)
  .handler(async ({ data }) => {
    const rows = await db.query.bazar.findMany({
      where: (t, { and }) => and(eq(t.monthId, data.monthId), isNull(t.deletedAt)),
      orderBy: [asc(bazar.bazarDate)],
      with: { member: { columns: { id: true, name: true } } },
    })
    return rows.map((r) => ({
      id: r.id,
      memberId: r.memberId,
      memberName: r.member.name,
      monthId: r.monthId,
      amount: Number(r.amount),
      description: r.description,
      bazarDate: r.bazarDate,
      status: r.status as 'pending' | 'approved' | 'rejected',
      approvedBy: r.approvedBy,
      approvedAt: r.approvedAt?.toISOString() ?? null,
      createdAt: r.createdAt?.toISOString(),
      updatedAt: r.updatedAt?.toISOString() ?? null,
      createdBy: r.createdBy,
      updatedBy: r.updatedBy,
    }))
  })

export const createBazar = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(bazarFields.extend({ monthId: id })))
  .handler(async ({ data, context }) => {
    const month = await assertMonthOpen(data.monthId)
    const [created] = await db
      .insert(bazar)
      .values({
        memberId: data.memberId,
        monthId: data.monthId,
        amount: String(data.amount),
        description: data.description || null,
        bazarDate: data.bazarDate,
        // Entries from ordinary members wait for the manager.
        status: canManage(context.user, month) ? 'approved' : 'pending',
        createdBy: context.user.id,
      })
      .returning()
    return created
  })

export const updateBazar = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(bazarFields.partial().extend({ id })))
  .handler(async ({ data, context }) => {
    const { id, ...fields } = data
    await assertCanManageEntry(context.user, bazar, id)

    const updateData: Record<string, unknown> = {}
    if (fields.memberId !== undefined) updateData.memberId = fields.memberId
    if (fields.amount !== undefined) updateData.amount = String(fields.amount)
    if (fields.description !== undefined) updateData.description = fields.description || null
    if (fields.bazarDate !== undefined) updateData.bazarDate = fields.bazarDate
    updateData.updatedBy = context.user.id

    const [updated] = await db.update(bazar).set(updateData).where(eq(bazar.id, id)).returning()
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
