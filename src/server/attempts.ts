import { createHash } from 'node:crypto'
import { getRequestIP, setResponseStatus } from '@tanstack/react-start/server'
import { inArray, lt, sql } from 'drizzle-orm'
import { db } from '../db'
import { attempts } from '../db/schema'
import { UserError } from './errors'

export const MINUTE = 60 * 1000
export const HOUR = 60 * MINUTE
/** No limit may count for longer than this, because older counts are deleted. */
const KEPT_FOR = 24 * HOUR

/** Hashed, so the table doesn't list who tried what from where. */
export const attemptKey = (...parts: string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex')

/** The visitor's internet connection. Vercel sets this header itself, so visitors can't fake it there. */
export const connection = () => getRequestIP({ xForwardedFor: true }) ?? 'unknown'

const inWords = (count: number, unit: 'minute' | 'hour') => new Intl.NumberFormat('en-US', { style: 'unit', unit, unitDisplay: 'long' }).format(count)

function waitFor(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / MINUTE))
  return minutes < 60 ? inWords(minutes, 'minute') : inWords(Math.ceil(minutes / 60), 'hour')
}

type Limit = { key: string; max: number; windowMs: number; tooMany: string }

/** Counts one attempt, and refuses it once there have been more than `max` since the first one. */
export async function countAttempt({ key, max, windowMs, tooMany }: Limit, tx: Pick<typeof db, 'insert'> = db): Promise<void> {
  const now = new Date()
  const isOver = lt(attempts.startedAt, new Date(now.getTime() - windowMs))
  const [{ count, startedAt }] = await tx
    .insert(attempts)
    .values({ key, count: 1, startedAt: now })
    .onConflictDoUpdate({
      target: attempts.key,
      set: {
        count: sql`CASE WHEN ${isOver} THEN 1 ELSE ${attempts.count} + 1 END`,
        startedAt: sql`CASE WHEN ${isOver} THEN EXCLUDED.started_at ELSE ${attempts.startedAt} END`,
      },
    })
    .returning()
  if (count <= max) return

  setResponseStatus(429)
  throw new UserError(`${tooMany} Try again in ${waitFor(startedAt.getTime() + windowMs - now.getTime())}.`)
}

/** For attempts that turned out fine, where only failures should count. */
export async function takeBackAttempts(keys: string[]): Promise<void> {
  await db
    .update(attempts)
    .set({ count: sql`GREATEST(${attempts.count} - 1, 0)` })
    .where(inArray(attempts.key, keys))
}

export async function clearOldAttempts(): Promise<void> {
  await db.delete(attempts).where(lt(attempts.startedAt, new Date(Date.now() - KEPT_FOR)))
}
