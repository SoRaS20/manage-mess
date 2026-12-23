import { createHash } from 'node:crypto'
import { getRequestIP, setResponseStatus } from '@tanstack/react-start/server'
import { eq, inArray, lt, or, sql } from 'drizzle-orm'
import { db } from '../db'
import { signInAttempts } from '../db/schema'
import { UserError } from './errors'

const WINDOW_MS = 15 * 60 * 1000
const MAX_PER_PERSON = 5
/** Higher, because a whole mess often shares one internet connection. */
const MAX_PER_CONNECTION = 30
/** From anywhere. Stops someone who keeps changing connections. */
const MAX_PER_USERNAME = 30

// Hashed, so the table doesn't list who tried to sign in from where.
const hashKey = (...parts: string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex')

function keysFor(username: string) {
  const name = username.toLowerCase()
  // Vercel sets this header itself, so visitors can't fake it there.
  const connection = getRequestIP({ xForwardedFor: true }) ?? 'unknown'
  return { connection: hashKey('connection', connection), person: hashKey('person', connection, name), username: hashKey('username', name) }
}

async function count(key: string, max: number) {
  const now = new Date()
  const isOver = lt(signInAttempts.startedAt, new Date(now.getTime() - WINDOW_MS))
  const [{ attempts, startedAt }] = await db
    .insert(signInAttempts)
    .values({ key, attempts: 1, startedAt: now })
    .onConflictDoUpdate({
      target: signInAttempts.key,
      set: {
        attempts: sql`CASE WHEN ${isOver} THEN 1 ELSE ${signInAttempts.attempts} + 1 END`,
        startedAt: sql`CASE WHEN ${isOver} THEN EXCLUDED.started_at ELSE ${signInAttempts.startedAt} END`,
      },
    })
    .returning()
  if (attempts <= max) return

  const minutes = Math.max(1, Math.ceil((startedAt.getTime() + WINDOW_MS - now.getTime()) / 60_000))
  setResponseStatus(429)
  throw new UserError(`Too many sign-in attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`)
}

/**
 * Call before checking a password. Counting first means many tries at the same moment can't slip through.
 * The username comes last, so one connection can't use up the tries of someone it's guessing at.
 */
export async function countSignInAttempt(username: string): Promise<void> {
  const keys = keysFor(username)
  await count(keys.connection, MAX_PER_CONNECTION)
  await count(keys.person, MAX_PER_PERSON)
  await count(keys.username, MAX_PER_USERNAME)
}

/** Only failures should count, so a successful sign-in takes its own attempt back. Also clears out old counts. */
export async function forgiveSignInAttempt(username: string): Promise<void> {
  const keys = keysFor(username)
  await db
    .update(signInAttempts)
    .set({ attempts: sql`GREATEST(${signInAttempts.attempts} - 1, 0)` })
    .where(inArray(signInAttempts.key, [keys.connection, keys.username]))
  await db.delete(signInAttempts).where(or(eq(signInAttempts.key, keys.person), lt(signInAttempts.startedAt, new Date(Date.now() - WINDOW_MS))))
}
