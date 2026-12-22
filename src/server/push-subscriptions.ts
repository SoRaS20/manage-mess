import { createServerFn } from '@tanstack/react-start'
import { eq, or } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { pushSubscriptions } from '../db/schema'
import { isPushService } from '../lib/push'
import { requireUser } from './middleware'
import { pushKeys } from './push'
import { input } from './validation'

/** The public half, which a browser needs to turn alerts on. */
export const getPushKey = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .handler(async () => pushKeys()?.publicKey ?? null)

const subscription = z.object({
  endpoint: z.string().max(1000).refine(isPushService, "This browser's alert service isn't supported."),
  p256dh: z.string().regex(/^[\w-]{87}$/, 'Invalid key'),
  auth: z.string().regex(/^[\w-]{22}$/, 'Invalid key'),
})

/** Alerts belong to a sign-in, so they end with it: on sign-out, a password reset, or when it expires. */
export const savePushSubscription = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(subscription))
  .handler(async ({ data, context: { sessionId } }) => {
    await db.transaction(async (tx) => {
      // The same browser may have been used under an earlier sign-in.
      await tx.delete(pushSubscriptions).where(or(eq(pushSubscriptions.sessionId, sessionId), eq(pushSubscriptions.endpoint, data.endpoint)))
      await tx.insert(pushSubscriptions).values({ sessionId, ...data })
    })
    return { success: true }
  })

export const removePushSubscription = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.sessionId, context.sessionId))
    return { success: true }
  })
