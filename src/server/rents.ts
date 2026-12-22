import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { rents } from '../db/schema'
import { setMemberAmounts } from './entries'
import { requireUser } from './middleware'
import { amount, id, input } from './validation'

/** Sets rent for any number of members at once. */
export const setRents = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ monthId: id, entries: z.array(z.object({ memberId: id, amount: amount.nullable() })).max(200) })))
  .handler(({ data, context }) => setMemberAmounts(context.user, rents, data.monthId, data.entries))
