import { createServerFn } from '@tanstack/react-start'
import { eq, and, asc, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { previousBalances } from '../db/schema'
import { assertCanManageEntry, softDeleteEntry } from './entries'
import { requireUser } from './middleware'
import { assertCanManageMonth } from './utils'
import { amount, description, id, idInput, input, monthInput } from './validation'

const balanceFields = z.object({ memberId: id, monthId: id, amount, description })

export const listPreviousBalancesByMonth = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(monthInput)
  .handler(async ({ data }) => {
    const rows = await db.query.previousBalances.findMany({
      where: (t, { and }) => and(eq(t.monthId, data.monthId), isNull(t.deletedAt)),
      orderBy: [asc(previousBalances.createdAt)],
      with: { member: { columns: { id: true, name: true } } },
    })
    return rows.map((r) => ({
      id: r.id,
      memberId: r.memberId,
      memberName: r.member.name,
      monthId: r.monthId,
      amount: Number(r.amount),
      description: r.description,
      createdAt: r.createdAt?.toISOString(),
      updatedAt: r.updatedAt?.toISOString() ?? null,
      createdBy: r.createdBy,
      updatedBy: r.updatedBy,
    }))
  })

export const createPreviousBalance = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(balanceFields))
  .handler(async ({ data, context }) => {
    await assertCanManageMonth(context.user, data.monthId)

    // Check for existing (including soft-deleted) to handle unique index and allow restore
    const [existing] = await db
      .select()
      .from(previousBalances)
      .where(and(eq(previousBalances.memberId, data.memberId), eq(previousBalances.monthId, data.monthId)))
      .limit(1)

    if (existing) {
      if (existing.deletedAt) {
        // Restore soft-deleted row
        const [restored] = await db
          .update(previousBalances)
          .set({
            amount: String(data.amount),
            description: data.description || null,
            updatedBy: context.user.id,
            deletedAt: null,
            deletedBy: null,
          })
          .where(eq(previousBalances.id, existing.id))
          .returning()
        return restored
      }
      // Update existing active row
      const [updated] = await db
        .update(previousBalances)
        .set({ amount: String(data.amount), description: data.description || null, updatedBy: context.user.id })
        .where(eq(previousBalances.id, existing.id))
        .returning()
      return updated
    }

    // No existing — try insert, handle race condition where concurrent soft-deleted row exists
    try {
      const [created] = await db
        .insert(previousBalances)
        .values({
          memberId: data.memberId,
          monthId: data.monthId,
          amount: String(data.amount),
          description: data.description || null,
          createdBy: context.user.id,
        })
        .returning()
      return created
    } catch (err: any) {
      if (err?.code === '23505' || err?.cause?.code === '23505') {
        // Unique violation — fetch again and update (covers soft-deleted case where insert hit unique index)
        const [conflict] = await db
          .select()
          .from(previousBalances)
          .where(and(eq(previousBalances.memberId, data.memberId), eq(previousBalances.monthId, data.monthId)))
          .limit(1)
        if (conflict) {
          const [updated] = await db
            .update(previousBalances)
            .set({
              amount: String(data.amount),
              description: data.description || null,
              updatedBy: context.user.id,
              deletedAt: null,
              deletedBy: null,
            })
            .where(eq(previousBalances.id, conflict.id))
            .returning()
          return updated
        }
      }
      throw err
    }
  })

export const updatePreviousBalance = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(balanceFields.partial().extend({ id })))
  .handler(async ({ data, context }) => {
    const { id, ...fields } = data
    const existing = await assertCanManageEntry(context.user, previousBalances, id)

    // Moving an entry needs access to the month it lands in too.
    if (fields.monthId !== undefined && fields.monthId !== existing.monthId) await assertCanManageMonth(context.user, fields.monthId)

    const updateData: Record<string, unknown> = {}
    if (fields.memberId !== undefined) updateData.memberId = fields.memberId
    if (fields.monthId !== undefined) updateData.monthId = fields.monthId
    if (fields.amount !== undefined) updateData.amount = String(fields.amount)
    if (fields.description !== undefined) updateData.description = fields.description || null
    updateData.updatedBy = context.user.id

    const [updated] = await db.update(previousBalances).set(updateData).where(eq(previousBalances.id, id)).returning()
    return updated
  })

export const deletePreviousBalance = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(idInput)
  .handler(({ data, context }) => softDeleteEntry(context.user, previousBalances, data.id))
