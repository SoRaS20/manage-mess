import { createServerFn } from '@tanstack/react-start'
import { and, asc, count, desc, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { invites, members, messes, users } from '../db/schema'
import { username } from '../lib/account-rules'
import { UserError } from './errors'
import { isUsernameTaken, usernameTaken } from './logins'
import { requireAppAdmin } from './middleware'
import { idInput, input } from './validation'

// For whoever runs the app. They see which messes exist and who to contact, never what's inside one.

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
        .select({ messId: users.messId, username: users.username, name: members.name })
        .from(users)
        .leftJoin(members, and(eq(members.userId, users.id), isNull(members.deletedAt)))
        .where(and(eq(users.role, 'ADMIN'), isNull(users.deletedAt)))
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
        admins: admins.filter((a) => a.messId === mess.id).map(({ username, name }) => ({ username, name })),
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
