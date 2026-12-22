import { createServerFn } from '@tanstack/react-start'
import { eq, asc, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { deposits } from '../db/schema'
import { assertCanManageEntry, softDeleteEntry } from './entries'
import { requireUser } from './middleware'
import { assertCanManageMonth } from './utils'
import { amount, description, id, idInput, input, isoDate, monthInput } from './validation'

const depositFields = z.object({ memberId: id, amount, description, depositDate: isoDate })

export const listDepositsByMonth = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(monthInput)
  .handler(async ({ data }) => {
    const rows = await db.query.deposits.findMany({
      where: (t, { and }) => and(eq(t.monthId, data.monthId), isNull(t.deletedAt)),
      orderBy: [asc(deposits.depositDate)],
      with: { member: { columns: { id: true, name: true } } },
    })
    return rows.map((r) => ({
      id: r.id,
      memberId: r.memberId,
      memberName: r.member.name,
      monthId: r.monthId,
      amount: Number(r.amount),
      depositDate: r.depositDate,
      description: r.description,
      createdAt: r.createdAt?.toISOString(),
      updatedAt: r.updatedAt?.toISOString() ?? null,
      createdBy: r.createdBy,
      updatedBy: r.updatedBy,
    }))
  })

export const createDeposit = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(depositFields.extend({ monthId: id })))
  .handler(async ({ data, context }) => {
    await assertCanManageMonth(context.user, data.monthId)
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
    return created
  })

export const updateDeposit = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(depositFields.partial().extend({ id })))
  .handler(async ({ data, context }) => {
    const { id, ...fields } = data
    await assertCanManageEntry(context.user, deposits, id)

    const updateData: Record<string, unknown> = {}
    if (fields.memberId !== undefined) updateData.memberId = fields.memberId
    if (fields.amount !== undefined) updateData.amount = String(fields.amount)
    if (fields.depositDate !== undefined) updateData.depositDate = fields.depositDate
    if (fields.description !== undefined) updateData.description = fields.description || null
    updateData.updatedBy = context.user.id

    const [updated] = await db.update(deposits).set(updateData).where(eq(deposits.id, id)).returning()
    return updated
  })

export const deleteDeposit = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => softDeleteEntry(context.user, deposits, data.id))
