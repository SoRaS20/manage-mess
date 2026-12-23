import { createServerFn } from '@tanstack/react-start'
import { and, eq, asc, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { members, users } from '../db/schema'
import { isPhone, password, personName } from '../lib/account-rules'
import { welcomeNotice } from '../lib/rules'
import { UserError } from './errors'
import { createLogin, setPassword } from './logins'
import { requireAdmin, requireUser } from './middleware'
import { notify, userIs } from './notify'
import type { SessionUser } from './session'
import { id, idInput, input, isoDate } from './validation'

const phone = z
  .string()
  .trim()
  .refine((v) => !v || isPhone(v), 'Phone must be 6-20 characters (digits, +, -)')
  .optional()

// The form always sends these, so they only have to be valid when a login is being created.
const loginFields = { createAppUser: z.boolean().optional(), username: z.string().optional(), password: z.string().optional() }

const createMemberLogin = (admin: SessionUser, login: { username?: string; password?: string }) =>
  createLogin({ username: login.username ?? '', password: login.password ?? '', messId: admin.mess.id, role: 'MEMBER', createdBy: admin.id })

/** New members see how the mess works, and agree to it, the first time they sign in. */
const welcome = (admin: SessionUser, userId: number) =>
  notify(admin, userIs(userId), { body: welcomeNotice(admin.mess.name, admin.mess.settings), topic: 'rules', needsConsent: true })

/** Matches a member only if they belong to the user's own mess. */
const ownMember = (user: SessionUser, memberId: number) => and(eq(members.id, memberId), eq(members.messId, user.mess.id), isNull(members.deletedAt))

async function findMember(user: SessionUser, memberId: number) {
  const [member] = await db.select().from(members).where(ownMember(user, memberId)).limit(1)
  if (!member) throw new UserError('Member not found')
  return member
}

/** Otherwise another admin of the same mess could take over the whole app, or lock out whoever runs it. */
async function assertNotAppAdmin(userId: number | null) {
  if (userId === null) return
  const [account] = await db.select({ isAppAdmin: users.isAppAdmin }).from(users).where(eq(users.id, userId)).limit(1)
  if (account?.isAppAdmin) throw new UserError("This person runs the app, so you can't do that to their account.")
}

export const listMembers = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(() => ({}))
  .handler(async ({ context }) => {
    return db.query.members.findMany({
      where: and(eq(members.messId, context.user.mess.id), isNull(members.deletedAt)),
      orderBy: [asc(members.name)],
      with: { user: { columns: { id: true, username: true, role: true } } },
    })
  })

export const createMember = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(input(z.object({ name: personName, phone, joinDate: isoDate, ...loginFields })))
  .handler(async ({ data, context }) => {
    const userId = data.createAppUser ? await createMemberLogin(context.user, data) : null

    const [member] = await db
      .insert(members)
      .values({
        messId: context.user.mess.id,
        name: data.name,
        phone: data.phone || null,
        joinDate: data.joinDate,
        userId,
        createdBy: context.user.id,
      })
      .returning()

    if (userId !== null) await welcome(context.user, userId)
    return member
  })

export const updateMember = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(
    input(
      z.object({
        id,
        name: personName.optional(),
        phone,
        joinDate: isoDate.optional(),
        active: z.boolean().optional(),
        banned: z.boolean().optional(),
        ...loginFields,
      }),
    ),
  )
  .handler(async ({ data, context }) => {
    const { id, createAppUser, username, password, phone, ...fields } = data

    const existing = await findMember(context.user, id)
    if (fields.banned && existing.userId === context.user.id) throw new UserError("You can't ban yourself.")
    if (fields.banned) await assertNotAppAdmin(existing.userId)

    let userId: number | undefined
    if (createAppUser) {
      if (existing.userId) throw new UserError('This member already has a login')
      userId = await createMemberLogin(context.user, { username, password })
    }

    const [updated] = await db
      .update(members)
      .set({ ...fields, ...(phone !== undefined && { phone: phone || null }), userId, updatedBy: context.user.id })
      .where(eq(members.id, id))
      .returning()
    if (userId !== undefined) await welcome(context.user, userId)
    return updated
  })

export const toggleMemberActive = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    const member = await findMember(context.user, data.id)
    const [updated] = await db.update(members).set({ active: !member.active, updatedBy: context.user.id }).where(eq(members.id, data.id)).returning()
    return updated
  })

/** Admins can change settings, members and months. Nobody can change their own role, so a mess always has an admin. */
export const setMemberAdmin = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(input(z.object({ id, admin: z.boolean() })))
  .handler(async ({ data, context }) => {
    const { userId } = await findMember(context.user, data.id)
    if (!userId) throw new UserError('This member needs a login first.')
    if (userId === context.user.id) throw new UserError("You can't change your own role.")
    await db.update(users).set({ role: data.admin ? 'ADMIN' : 'MEMBER', updatedBy: context.user.id }).where(eq(users.id, userId))
    await notify(context.user, userIs(userId), {
      body: data.admin ? 'Made you an admin. You can now change settings, members and months.' : 'Removed you as an admin. You can still use everything a member can.',
    })
    return { success: true }
  })

/** For members who forgot theirs. Admins change their own in Account, where the current one is asked for. */
export const resetMemberPassword = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(input(z.object({ id, password })))
  .handler(async ({ data, context }) => {
    const { userId } = await findMember(context.user, data.id)
    if (!userId) throw new UserError('This member needs a login first.')
    if (userId === context.user.id) throw new UserError('Change your own password in Account.')
    await assertNotAppAdmin(userId)
    await setPassword({ userId, password: data.password, updatedBy: context.user.id })
    await notify(context.user, userIs(userId), { body: 'Reset your password. Choose your own in Account.', page: '/account' })
    return { success: true }
  })

export const deleteMember = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    const member = await findMember(context.user, data.id)
    if (member.userId === context.user.id) throw new UserError("You can't delete yourself.")
    await assertNotAppAdmin(member.userId)
    await db.update(members).set({ deletedAt: new Date(), deletedBy: context.user.id }).where(eq(members.id, member.id))
    return { success: true }
  })
