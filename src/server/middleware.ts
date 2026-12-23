import { createMiddleware } from '@tanstack/react-start'
import { setResponseStatus } from '@tanstack/react-start/server'
import { FORBIDDEN, SIGNED_OUT } from '../lib/auth-messages'
import { UserError } from './errors'
import { getSession, type SessionUser } from './session'

/**
 * Every server function is a public endpoint, so each one needs `requireUser`,
 * `requireAdmin` or `requireAppAdmin`. The only exceptions are sign-in, sign-out,
 * reading the current user, checking a new manager's username and starting a new mess.
 */
export const requireUser = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const session = await getSession()
  if (!session) {
    setResponseStatus(401)
    throw new UserError(SIGNED_OUT)
  }
  return next({ context: { user: session.user, sessionId: session.id } })
})

const requireUserWho = (isAllowed: (user: SessionUser) => boolean) =>
  createMiddleware({ type: 'function' })
    .middleware([requireUser])
    .server(async ({ next, context }) => {
      if (!isAllowed(context.user)) {
        setResponseStatus(403)
        throw new UserError(FORBIDDEN)
      }
      return next()
    })

/** Admins of the user's own mess. */
export const requireAdmin = requireUserWho((user) => user.role === 'ADMIN')

/** Whoever runs the app. */
export const requireAppAdmin = requireUserWho((user) => user.isAppAdmin)
