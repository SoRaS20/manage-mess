import { createServerFn } from '@tanstack/react-start'
import { eq, isNull } from 'drizzle-orm'
import { db } from '../db'
import { requireUser } from './middleware'
import { findMonth } from './utils'
import { monthInput } from './validation'

export const getLedgerByMonth = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(monthInput)
  .handler(async ({ data, context }) => {
    await findMonth(context.user, data.monthId)
    const bazarRows = await db.query.bazar.findMany({
      where: (t, { and }) => and(eq(t.monthId, data.monthId), isNull(t.deletedAt)),
      with: { member: { columns: { name: true } } },
    })
    const expenseRows = await db.query.expenses.findMany({
      where: (t, { and }) => and(eq(t.monthId, data.monthId), isNull(t.deletedAt)),
      with: { paidBy: { columns: { name: true } } },
    })
    const depositRows = await db.query.deposits.findMany({
      where: (t, { and }) => and(eq(t.monthId, data.monthId), isNull(t.deletedAt)),
      with: { member: { columns: { name: true } } },
    })
    const rentRows = await db.query.rents.findMany({
      where: (t, { and }) => and(eq(t.monthId, data.monthId), isNull(t.deletedAt)),
      with: { member: { columns: { name: true } } },
    })
    let previousBalanceRows: any[] = []
    try {
      previousBalanceRows = await db.query.previousBalances.findMany({
        where: (t, { and }) => and(eq(t.monthId, data.monthId), isNull(t.deletedAt)),
        with: { member: { columns: { name: true } } },
      })
    } catch {
      previousBalanceRows = []
    }

    const entries = [
      ...bazarRows.map((r) => ({
        type: 'bazar' as const,
        id: r.id,
        memberId: r.memberId,
        memberName: r.member.name,
        amount: Number(r.amount),
        description: r.description,
        category: undefined as string | undefined,
        expenseType: undefined as string | undefined,
        entryDate: r.bazarDate,
        status: r.status as 'pending' | 'approved' | 'rejected',
        createdAt: r.createdAt?.toISOString() ?? null,
        updatedAt: r.updatedAt?.toISOString() ?? null,
        createdBy: r.createdBy,
        updatedBy: r.updatedBy,
      })),
      ...expenseRows.map((r) => ({
        type: 'expense' as const,
        id: r.id,
        memberId: r.paidById,
        memberName: r.paidBy?.name ?? null,
        amount: Number(r.amount),
        description: r.description,
        category: r.category,
        expenseType: ((r as any).expenseType ?? 'billable') as string,
        entryDate: r.expenseDate,
        status: r.status as 'pending' | 'approved' | 'rejected',
        createdAt: r.createdAt?.toISOString() ?? null,
        updatedAt: r.updatedAt?.toISOString() ?? null,
        createdBy: r.createdBy,
        updatedBy: r.updatedBy,
      })),
      ...depositRows.map((r) => ({
        type: 'deposit' as const,
        id: r.id,
        memberId: r.memberId,
        memberName: r.member.name,
        amount: Number(r.amount),
        description: r.description,
        category: undefined as string | undefined,
        expenseType: undefined as string | undefined,
        entryDate: r.depositDate,
        status: 'approved' as const,
        createdAt: r.createdAt?.toISOString() ?? null,
        updatedAt: r.updatedAt?.toISOString() ?? null,
        createdBy: r.createdBy,
        updatedBy: r.updatedBy,
      })),
      ...rentRows.map((r) => ({
        type: 'rent' as const,
        id: r.id,
        memberId: r.memberId,
        memberName: r.member.name,
        amount: Number(r.amount),
        description: null as string | null,
        category: undefined as string | undefined,
        expenseType: undefined as string | undefined,
        entryDate: null as string | null,
        status: 'approved' as const,
        createdAt: r.createdAt?.toISOString() ?? null,
        updatedAt: r.updatedAt?.toISOString() ?? null,
        createdBy: r.createdBy,
        updatedBy: r.updatedBy,
      })),
      ...previousBalanceRows.map((r: any) => ({
        type: 'previous_balance' as const,
        id: r.id,
        memberId: r.memberId,
        memberName: r.member.name,
        amount: Number(r.amount),
        description: r.description,
        category: undefined as string | undefined,
        expenseType: undefined as string | undefined,
        entryDate: null as string | null,
        status: 'approved' as const,
        createdAt: r.createdAt?.toISOString() ?? null,
        updatedAt: r.updatedAt?.toISOString() ?? null,
        createdBy: r.createdBy,
        updatedBy: r.updatedBy,
      })),
    ]

    entries.sort((a, b) => {
      if (!a.createdAt || !b.createdAt) return 0
      return b.createdAt.localeCompare(a.createdAt)
    })

    return entries
  })
