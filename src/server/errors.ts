import { DrizzleQueryError } from 'drizzle-orm'

/** A problem to explain to the person using the app. The message of any other error is hidden from them (see `src/start.ts`). */
export class UserError extends Error {}

/** Logs without the values in a query, which can be private: messages, password hashes. */
export function logError(where: string, error: unknown) {
  if (!(error instanceof DrizzleQueryError)) return console.error(`[${where}]`, error)
  const cause = error.cause as (Error & { code?: string }) | undefined
  console.error(`[${where}] Database error ${cause?.code ?? ''}: ${cause?.message ?? 'unknown'}\n${error.query}`)
}
