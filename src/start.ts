import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { setResponseStatus } from '@tanstack/react-start/server'
import { UNEXPECTED } from './lib/auth-messages'
import { logError, UserError } from './server/errors'

/** Refuses calls from other websites. TanStack Start only adds this by itself when there is no `src/start.ts`. */
const sameSiteOnly = createCsrfMiddleware({ filter: ({ handlerType }) => handlerType === 'serverFn' })

/** Runs around every server function. Only a `UserError` reaches the screen as written; the rest may hold database details. */
const hideUnexpectedErrors = createMiddleware({ type: 'function' }).server(async ({ next, serverFnMeta }) => {
  try {
    return await next()
  } catch (error) {
    // Redirects are thrown too, but aren't errors.
    if (!(error instanceof Error) || error instanceof UserError) throw error
    logError(serverFnMeta.name, error)
    setResponseStatus(500)
    throw new UserError(UNEXPECTED)
  }
})

export const startInstance = createStart(() => ({
  requestMiddleware: [sameSiteOnly],
  functionMiddleware: [hideUnexpectedErrors],
}))
