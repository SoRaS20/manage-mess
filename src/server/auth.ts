import { createServerFn } from '@tanstack/react-start'
import { and, desc, eq, gt, isNull, ne, sql } from 'drizzle-orm'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { db } from '../db'
import { members, sessions, users } from '../db/schema'
import { password } from '../lib/account-rules'
import { UserError } from './errors'
import { setPassword } from './logins'
import { requireUser } from './middleware'
import { endSession, getSession, hasAccess, startSession } from './session'
import { countSignInAttempt, forgiveSignInAttempt } from './sign-in-limit'
import { id, input } from './validation'

// Public by design: returns null when signed out.
export const getCurrentUserFn = createServerFn({ method: 'GET' as const }).handler(async () => {
  const session = await getSession()
  return session?.user ?? null
})

// Public by design.
export const loginServerFn = createServerFn({ method: 'POST' as const })
  .validator(
    input(
      z.object({
        username: z.string().trim().min(1, 'Username is required').max(50, 'Invalid credentials'),
        password: z.string().min(1, 'Password is required').max(200, 'Invalid credentials'),
      }),
    ),
  )
  .handler(async ({ data }) => {
    await countSignInAttempt(data.username)
    const matches = await db
      .select()
      .from(users)
      .where(and(sql`LOWER(${users.username}) = LOWER(${data.username})`, isNull(users.deletedAt)))
    // Older accounts may differ only by case, so an exact match wins.
    const user = matches.find((u) => u.username === data.username) ?? matches[0]
    if (!user || !(await bcrypt.compare(data.password, user.password))) throw new UserError('Invalid credentials')

    const [member] = await db
      .select({ id: members.id, banned: members.banned })
      .from(members)
      .where(and(eq(members.userId, user.id), isNull(members.deletedAt)))
      .limit(1)
    if (!hasAccess({ role: user.role, memberId: member?.id ?? null, banned: member?.banned ?? null })) {
      throw new UserError('This account is banned or no longer active. Contact an admin.')
    }

    await forgiveSignInAttempt(data.username)
    await startSession(user.id)
    return { success: true }
  })

// Public by design: only ever ends the caller's own session.
export const logoutServerFn = createServerFn({ method: 'POST' as const }).handler(async () => {
  await endSession()
  return { success: true }
})

export const changePasswordServerFn = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ currentPassword: z.string().max(200), newPassword: password })))
  .handler(async ({ data, context }) => {
    const [user] = await db.select().from(users).where(eq(users.id, context.user.id)).limit(1)
    if (!user) throw new UserError('User not found')

    const valid = await bcrypt.compare(data.currentPassword, user.password)
    if (!valid) throw new UserError('Current password is incorrect')

    await setPassword({ userId: user.id, password: data.newPassword, updatedBy: user.id, keepSessionId: context.sessionId })
    return { message: 'Password changed successfully' }
  })

export const listSessionsServerFn = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const rows = await db
      .select({
        id: sessions.id,
        userAgent: sessions.userAgent,
        createdAt: sessions.createdAt,
        lastActiveAt: sessions.lastActiveAt,
      })
      .from(sessions)
      .where(and(eq(sessions.userId, context.user.id), gt(sessions.expiresAt, new Date())))
      .orderBy(desc(sessions.lastActiveAt))

    return rows.map((s) => ({
      ...s,
      isCurrent: s.id === context.sessionId,
      createdAt: s.createdAt.toISOString(),
      lastActiveAt: s.lastActiveAt.toISOString(),
    }))
  })

export const revokeSessionServerFn = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ sessionId: id })))
  .handler(async ({ data, context }) => {
    await db.delete(sessions).where(and(eq(sessions.id, data.sessionId), eq(sessions.userId, context.user.id)))
    return { message: 'Session revoked' }
  })

export const revokeOtherSessionsServerFn = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    await db.delete(sessions).where(and(eq(sessions.userId, context.user.id), ne(sessions.id, context.sessionId)))
    return { message: 'Other sessions revoked' }
  })
