import bcrypt from 'bcryptjs'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { users } from '../db/schema'
import { input, password, username } from './validation'

const checkLogin = input(z.object({ username, password }))

type NewLogin = { username: string; password: string; messId: number; role: 'ADMIN' | 'MEMBER'; createdBy?: number }

/** Creates a login and returns its user ID. Usernames are shared by every mess, because signing in asks for nothing else. */
export async function createLogin({ messId, role, createdBy, ...credentials }: NewLogin, tx: Pick<typeof db, 'select' | 'insert'> = db): Promise<number> {
  const login = checkLogin(credentials)
  const taken = new Error(`Username "${login.username}" is already taken`)

  const existing = await tx
    .select({ id: users.id })
    .from(users)
    .where(sql`LOWER(${users.username}) = LOWER(${login.username})`)
    .limit(1)
  if (existing.length > 0) throw taken

  const hash = await bcrypt.hash(login.password, 10)
  const [created] = await tx
    .insert(users)
    .values({ username: login.username, password: hash, role, messId, createdBy })
    .onConflictDoNothing()
    .returning({ id: users.id })
  if (!created) throw taken
  return created.id
}
