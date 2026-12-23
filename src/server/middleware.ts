import { createMiddleware } from '@tanstack/react-start'
import { setResponseStatus } from '@tanstack/react-start/server'
import { FORBIDDEN, SIGNED_OUT } from '../lib/auth-messages'
import { UserError } from './errors'
import { getSession } from './session'

/**
 * Every server function is a public endpoint, so each one needs `requireUser` or
 * `requireAdmin`. The only exceptions are sign-in,
 * sign-out, reading the current user and starting a new mess.
 */
export const requireUser = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const session = await getSession()
  if (!session) {
    setResponseStatus(401)
    throw new UserError(SIGNED_OUT)
  }
  return next({ context: { user: session.user, sessionId: session.id } })
})

export const requireAdmin = createMiddleware({ type: 'function' })
  .middleware([requireUser])
  .server(async ({ next, context }) => {
    if (context.user.role !== 'ADMIN') {
      setResponseStatus(403)
      throw new UserError(FORBIDDEN)
    }
    return next()
  })
