import { createHash, randomBytes } from 'node:crypto'
import { deleteCookie, getCookie, getRequestHeader, getRequestProtocol, setCookie } from '@tanstack/react-start/server'
import { and, eq, gt, isNull, lt } from 'drizzle-orm'
import { db } from '../db'
import { members, messes, sessions, users } from '../db/schema'
import { completeSettings, type MessSettings, type MessType } from '../lib/mess-settings'

const COOKIE = 'mess_session'
const DAY_MS = 24 * 60 * 60 * 1000
const SESSION_DAYS = 7

export type SessionUser = {
  id: number
  username: string
  role: 'ADMIN' | 'MEMBER'
  /** Runs the whole app. Separate from `role`, which is about their own mess. */
  isAppAdmin: boolean
  memberId: number | null
  mess: { id: number; name: string; type: MessType; settings: MessSettings }
}

/** Bans and deleted member profiles end access. Admins don't need a profile. */
export function hasAccess(account: { role: string; memberId: number | null; banned: boolean | null }): boolean {
  return !account.banned && (account.role === 'ADMIN' || account.memberId !== null)
}

// Only the hash is stored, so a database leak doesn't expose usable sessions.
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export async function startSession(userId: number): Promise<void> {
  const token = randomBytes(32).toString('base64url')
  const now = new Date()

  await db.delete(sessions).where(lt(sessions.expiresAt, now))
  await db.insert(sessions).values({
    token: hashToken(token),
    userId,
    expiresAt: new Date(now.getTime() + SESSION_DAYS * DAY_MS),
    userAgent: getRequestHeader('user-agent')?.slice(0, 500) ?? null,
    createdAt: now,
    lastActiveAt: now,
  })

  setCookie(COOKIE, token, {
    httpOnly: true,
    secure: getRequestProtocol({ xForwardedProto: true }) === 'https',
    sameSite: 'lax',
    path: '/',
    // The session row decides when access ends; the cookie only has to outlive it.
    maxAge: 365 * 24 * 60 * 60,
  })
}

export async function endSession(): Promise<void> {
  const token = getCookie(COOKIE)
  if (token) await db.delete(sessions).where(eq(sessions.token, hashToken(token)))
  deleteCookie(COOKIE, { path: '/' })
}

/** Reads role and member link from the database each time, so demotions, bans and revoked sessions apply at once. */
export async function getSession(): Promise<{ id: number; user: SessionUser } | null> {
  const token = getCookie(COOKIE)
  if (!token) return null

  const now = new Date()
  const [row] = await db
    .select({
      sessionId: sessions.id,
      lastActiveAt: sessions.lastActiveAt,
      userId: users.id,
      username: users.username,
      role: users.role,
      isAppAdmin: users.isAppAdmin,
      memberId: members.id,
      banned: members.banned,
      mess: { id: messes.id, name: messes.name, type: messes.type, settings: messes.settings },
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(messes, and(eq(messes.id, users.messId), isNull(messes.deletedAt)))
    .leftJoin(members, and(eq(members.userId, users.id), isNull(members.deletedAt)))
    .where(and(eq(sessions.token, hashToken(token)), gt(sessions.expiresAt, now), isNull(users.deletedAt)))
    .limit(1)
  if (!row || !hasAccess(row)) return null

  // Active users stay signed in; writing at most once a day keeps reads cheap.
  if (now.getTime() - row.lastActiveAt.getTime() > DAY_MS) {
    await db
      .update(sessions)
      .set({ lastActiveAt: now, expiresAt: new Date(now.getTime() + SESSION_DAYS * DAY_MS) })
      .where(eq(sessions.id, row.sessionId))
  }

  return {
    id: row.sessionId,
    user: {
      id: row.userId,
      username: row.username,
      role: row.role === 'ADMIN' ? 'ADMIN' : 'MEMBER',
      isAppAdmin: row.isAppAdmin,
      memberId: row.memberId,
      mess: { ...row.mess, settings: completeSettings(row.mess.settings) },
    },
  }
}
