import { createServerFn } from '@tanstack/react-start'
import { eq, and, asc, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { rents } from '../db/schema'
import { assertCanManageEntry, softDeleteEntry } from './entries'
import { requireUser } from './middleware'
import { assertCanManageMonth } from './utils'
import { amount, id, idInput, input, monthInput } from './validation'

const rentFields = z.object({ memberId: id, monthId: id, amount })

export const listRentsByMonth = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(monthInput)
  .handler(async ({ data }) => {
    const rows = await db.query.rents.findMany({
      where: (t, { and }) => and(eq(t.monthId, data.monthId), isNull(t.deletedAt)),
      orderBy: [asc(rents.createdAt)],
      with: { member: { columns: { id: true, name: true } } },
    })
    return rows.map((r) => ({
      id: r.id,
      memberId: r.memberId,
      memberName: r.member.name,
      monthId: r.monthId,
      amount: Number(r.amount),
      createdAt: r.createdAt?.toISOString(),
      updatedAt: r.updatedAt?.toISOString() ?? null,
      createdBy: r.createdBy,
      updatedBy: r.updatedBy,
    }))
  })

export const createRent = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(rentFields))
  .handler(async ({ data, context }) => {
    await assertCanManageMonth(context.user, data.monthId)

    const [existing] = await db
      .select()
      .from(rents)
      .where(and(eq(rents.memberId, data.memberId), eq(rents.monthId, data.monthId)))
      .limit(1)

    if (existing) {
      const [updated] = await db
        .update(rents)
        .set({
          amount: String(data.amount),
          updatedBy: context.user.id,
          deletedAt: null,
          deletedBy: null,
        })
        .where(eq(rents.id, existing.id))
        .returning()
      return updated
    }

    const [created] = await db
      .insert(rents)
      .values({
        memberId: data.memberId,
        monthId: data.monthId,
        amount: String(data.amount),
        createdBy: context.user.id,
      })
      .returning()
    return created
  })

export const updateRent = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(rentFields.partial().extend({ id })))
  .handler(async ({ data, context }) => {
    const { id, ...fields } = data
    const existing = await assertCanManageEntry(context.user, rents, id)

    // Moving an entry needs access to the month it lands in too.
    if (fields.monthId !== undefined && fields.monthId !== existing.monthId) await assertCanManageMonth(context.user, fields.monthId)

    const updateData: Record<string, unknown> = {}
    if (fields.memberId !== undefined) updateData.memberId = fields.memberId
    if (fields.monthId !== undefined) updateData.monthId = fields.monthId
    if (fields.amount !== undefined) updateData.amount = String(fields.amount)
    updateData.updatedBy = context.user.id

    const [updated] = await db.update(rents).set(updateData).where(eq(rents.id, id)).returning()
    return updated
  })

export const deleteRent = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => softDeleteEntry(context.user, rents, data.id))
