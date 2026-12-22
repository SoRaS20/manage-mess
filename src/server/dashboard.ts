import { createServerFn } from '@tanstack/react-start'
import { requireUser } from './middleware'
import { loadMonthBalances } from './month-balances'
import { monthInput } from './validation'

export const getDashboardSummary = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(monthInput)
  .handler(async ({ data }) => {
    const balances = await loadMonthBalances(data.monthId)
    if (!balances) return null

    const { month, summary } = balances
    return { monthId: month.id, year: month.year, monthNo: month.monthNo, closed: month.closed, ...summary }
  })
