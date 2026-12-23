import { and, eq, isNull, sql } from 'drizzle-orm'
import { db } from '../db'
import { invites } from '../db/schema'
import { attemptKey, connection, countAttempt, HOUR, takeBackAttempts } from './attempts'
import { UserError } from './errors'

/** Usernames are matched without regard to capitals everywhere, as they are when signing in. */
async function findInvite(username: string, tx: Pick<typeof db, 'select'> = db) {
  const [invite] = await tx
    .select()
    .from(invites)
    .where(and(sql`LOWER(${invites.username}) = LOWER(${username})`, isNull(invites.deletedAt)))
    .limit(1)
  return invite
}

/** Given to a manager who hasn't signed up yet, so nobody else may take it. */
export async function isReserved(username: string, tx?: Pick<typeof db, 'select'>): Promise<boolean> {
  return (await findInvite(username, tx))?.messId === null
}

/** Finds an invite someone can still sign up with. Wrong tries are limited, because the username is all it takes. */
export async function findOpenInvite(username: string) {
  const key = attemptKey('invite', connection())
  await countAttempt({ key, max: 10, windowMs: HOUR, tooMany: 'Too many tries.' })

  const invite = await findInvite(username)
  if (!invite) throw new UserError("That username hasn't been given out. Check the spelling, or ask the app's admin for one.")
  if (invite.messId !== null) throw new UserError("That username is already in use. If it's yours, sign in instead.")

  await takeBackAttempts([key])
  return invite
}

/** Only one sign-up can win, even if two arrive together. */
export async function claimInvite(id: number, messId: number, tx: Pick<typeof db, 'update'>): Promise<void> {
  const claimed = await tx
    .update(invites)
    .set({ messId })
    .where(and(eq(invites.id, id), isNull(invites.messId), isNull(invites.deletedAt)))
    .returning({ id: invites.id })
  if (claimed.length === 0) throw new UserError('That username is no longer available. Ask the app\'s admin for another.')
}
