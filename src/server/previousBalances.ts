import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { previousBalances } from '../db/schema'
import { setMemberAmounts } from './entries'
import { requireUser } from './middleware'
import { id, input, signedAmount } from './validation'

/** Sets carried-over balances. Positive means the member owes, negative means they are in credit. */
export const setPreviousBalances = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ monthId: id, entries: z.array(z.object({ memberId: id, amount: signedAmount.nullable() })).max(200) })))
  .handler(({ data, context }) => setMemberAmounts(context.user, previousBalances, data.monthId, data.entries))
