import { createServerFn } from '@tanstack/react-start'
import { requireUser } from './middleware'
import { loadMonthBalances } from './month-balances'
import { monthInput } from './validation'

export const getMonthlyReport = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(monthInput)
  .handler(({ data, context }) => loadMonthBalances(context.user, data.monthId))
