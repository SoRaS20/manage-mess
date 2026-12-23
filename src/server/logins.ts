import bcrypt from 'bcryptjs'
import { and, eq, ne, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { sessions, users } from '../db/schema'
import { password, username } from '../lib/account-rules'
import { UserError } from './errors'
import { isReserved } from './invites'
import { input } from './validation'

const checkLogin = input(z.object({ username, password }))

type NewLogin = { username: string; password: string; messId: number; role: 'ADMIN' | 'MEMBER'; createdBy?: number }

const hashPassword = (plain: string) => bcrypt.hash(plain, 10)

export const usernameTaken = (name: string) => new UserError(`Username "${name}" is already taken`)

/** By a login in any mess, or by a manager who hasn't signed up yet. */
export async function isUsernameTaken(name: string, tx: Pick<typeof db, 'select'> = db): Promise<boolean> {
  const [existing] = await tx
    .select({ id: users.id })
    .from(users)
    .where(sql`LOWER(${users.username}) = LOWER(${name})`)
    .limit(1)
  return !!existing || isReserved(name, tx)
}

/** Creates a login and returns its user ID. Usernames are shared by every mess, because signing in asks for nothing else. */
export async function createLogin({ messId, role, createdBy, ...credentials }: NewLogin, tx: Pick<typeof db, 'select' | 'insert'> = db): Promise<number> {
  const login = checkLogin(credentials)
  if (await isUsernameTaken(login.username, tx)) throw usernameTaken(login.username)

  const hash = await hashPassword(login.password)
  const [created] = await tx
    .insert(users)
    .values({ username: login.username, password: hash, role, messId, createdBy })
    .onConflictDoNothing()
    .returning({ id: users.id })
  if (!created) throw usernameTaken(login.username)
  return created.id
}

/** Sets a new password and signs the user out everywhere, except in the session they may have changed it from. */
export async function setPassword({ userId, password, updatedBy, keepSessionId }: { userId: number; password: string; updatedBy: number; keepSessionId?: number }) {
  const hash = await hashPassword(password)
  await db.transaction(async (tx) => {
    await tx.update(users).set({ password: hash, updatedBy }).where(eq(users.id, userId))
    await tx.delete(sessions).where(and(eq(sessions.userId, userId), keepSessionId === undefined ? undefined : ne(sessions.id, keepSessionId)))
  })
}
