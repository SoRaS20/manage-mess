import { createServerFn } from '@tanstack/react-start'
import { and, asc, count, desc, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { invites, members, messes, users } from '../db/schema'
import { password, username } from '../lib/account-rules'
import { UserError } from './errors'
import { isUsernameTaken, setPassword, usernameTaken } from './logins'
import { requireAppAdmin } from './middleware'
import { notify, userIs } from './notify'
import { canSignIn, isAdmin, ownProfile, personName } from './people'
import { id, idInput, input } from './validation'

// For whoever runs the app. They see which messes exist and who to contact, never what's inside one.

/** Admins of a mess who can sign in to it. */
const runsMess = and(isAdmin, canSignIn)

export const getAppOverview = createServerFn({ method: 'GET' as const })
  .middleware([requireAppAdmin])
  .handler(async () => {
    const [messRows, admins, waiting] = await Promise.all([
      db
        .select({ id: messes.id, name: messes.name, type: messes.type, contact: messes.contact, createdAt: messes.createdAt, memberCount: count(members.id) })
        .from(messes)
        .leftJoin(members, and(eq(members.messId, messes.id), isNull(members.deletedAt)))
        .where(isNull(messes.deletedAt))
        .groupBy(messes.id)
        .orderBy(desc(messes.createdAt), desc(messes.id)),
      db
        .select({ messId: users.messId, userId: users.id, username: users.username, name: personName })
        .from(users)
        .leftJoin(members, ownProfile)
        .where(runsMess)
        .orderBy(asc(users.id)),
      db
        .select({ id: invites.id, username: invites.username, note: invites.note, createdAt: invites.createdAt })
        .from(invites)
        .where(and(isNull(invites.messId), isNull(invites.deletedAt)))
        .orderBy(desc(invites.id)),
    ])

    return {
      messes: messRows.map((mess) => ({
        ...mess,
        createdAt: mess.createdAt.toISOString(),
        admins: admins.filter((a) => a.messId === mess.id).map(({ userId, username, name }) => ({ userId, username, name })),
      })),
      invites: waiting.map((invite) => ({ ...invite, createdAt: invite.createdAt.toISOString() })),
    }
  })

export const createInvite = createServerFn({ method: 'POST' as const })
  .middleware([requireAppAdmin])
  .validator(input(z.object({ username, note: z.string().trim().max(100, 'Keep the note under 100 characters').optional() })))
  .handler(async ({ data, context }) => {
    if (await isUsernameTaken(data.username)) throw usernameTaken(data.username)
    const [created] = await db
      .insert(invites)
      .values({ username: data.username, note: data.note || null, createdBy: context.user.id })
      .onConflictDoNothing()
      .returning({ id: invites.id })
    if (!created) throw usernameTaken(data.username)
    return created
  })

/** Takes back a username nobody has signed up with yet. */
export const deleteInvite = createServerFn({ method: 'POST' as const })
  .middleware([requireAppAdmin])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    const deleted = await db
      .update(invites)
      .set({ deletedAt: new Date(), deletedBy: context.user.id })
      .where(and(eq(invites.id, data.id), isNull(invites.messId), isNull(invites.deletedAt)))
      .returning({ id: invites.id })
    if (deleted.length === 0) throw new UserError('That username has already been used or taken back.')
    return { success: true }
  })

/** For managers who forgot theirs. Members ask an admin of their own mess instead. */
export const resetManagerPassword = createServerFn({ method: 'POST' as const })
  .middleware([requireAppAdmin])
  .validator(input(z.object({ userId: id, password })))
  .handler(async ({ data: { userId, password }, context: { user } }) => {
    if (userId === user.id) throw new UserError('Change your own password in Account.')
    const [manager] = await db
      .select({ messId: users.messId })
      .from(users)
      .leftJoin(members, ownProfile)
      .where(and(eq(users.id, userId), runsMess))
      .limit(1)
    if (!manager) throw new UserError("This person doesn't run a mess any more.")

    await setPassword({ userId, password, updatedBy: user.id })
    await notify({ id: user.id, mess: { id: manager.messId } }, userIs(userId), { body: "Reset your password, as the app's admin. Choose your own in Account.", page: '/account' })
    return { success: true }
  })
