import { eq, inArray, sql } from 'drizzle-orm'
import { db } from '../db'
import { attempts } from '../db/schema'
import { attemptKey, clearOldAttempts, connection, countAttempt, MINUTE } from './attempts'

const LIMIT = { windowMs: 15 * MINUTE, tooMany: 'Too many sign-in attempts.' }
const MAX_PER_PERSON = 5
/** Higher, because a whole mess often shares one internet connection. */
const MAX_PER_CONNECTION = 30
/** From anywhere. Stops someone who keeps changing connections. */
const MAX_PER_USERNAME = 30

function keysFor(username: string) {
  const name = username.toLowerCase()
  const from = connection()
  return { connection: attemptKey('connection', from), person: attemptKey('person', from, name), username: attemptKey('username', name) }
}

/**
 * Call before checking a password. Counting first means many tries at the same moment can't slip through.
 * The username comes last, so one connection can't use up the tries of someone it's guessing at.
 */
export async function countSignInAttempt(username: string): Promise<void> {
  const keys = keysFor(username)
  await countAttempt({ ...LIMIT, key: keys.connection, max: MAX_PER_CONNECTION })
  await countAttempt({ ...LIMIT, key: keys.person, max: MAX_PER_PERSON })
  await countAttempt({ ...LIMIT, key: keys.username, max: MAX_PER_USERNAME })
}

/** Only failures should count, so a successful sign-in takes its own attempt back. Also clears out old counts. */
export async function forgiveSignInAttempt(username: string): Promise<void> {
  const keys = keysFor(username)
  await db
    .update(attempts)
    .set({ count: sql`GREATEST(${attempts.count} - 1, 0)` })
    .where(inArray(attempts.key, [keys.connection, keys.username]))
  await db.delete(attempts).where(eq(attempts.key, keys.person))
  await clearOldAttempts()
}
