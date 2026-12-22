import { createServerFn } from '@tanstack/react-start'
import { and, eq, asc, sql, isNull } from 'drizzle-orm'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { db } from '../db'
import { members, users } from '../db/schema'
import { requireAdmin, requireUser } from './middleware'
import { id, idInput, input, isoDate, password, username } from './validation'

const name = z.string().trim().min(2, 'Name must be 2-100 characters').max(100, 'Name must be 2-100 characters')
const phone = z
  .string()
  .trim()
  .refine((v) => !v || /^[0-9+\-\s]{6,20}$/.test(v), 'Phone must be 6-20 characters (digits, +, -)')
  .optional()

// The form always sends these, so they only have to be valid when a login is being created.
const loginFields = { createAppUser: z.boolean().optional(), username: z.string().optional(), password: z.string().optional() }

/** Creates a member login and returns its user ID. */
async function createLogin(rawUsername: string | undefined, rawPassword: string | undefined, createdBy: number): Promise<number> {
  const login = input(z.object({ username, password }))({ username: rawUsername ?? '', password: rawPassword ?? '' })

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(sql`LOWER(${users.username}) = LOWER(${login.username})`)
    .limit(1)
  if (existing.length > 0) throw new Error(`Username "${login.username}" is already taken`)

  const hash = await bcrypt.hash(login.password, 10)
  const [created] = await db
    .insert(users)
    .values({ username: login.username, password: hash, role: 'MEMBER', createdBy })
    .onConflictDoNothing()
    .returning({ id: users.id })
  if (!created) throw new Error(`Username "${login.username}" is already taken`)
  return created.id
}

export const listMembers = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(() => ({}))
  .handler(async () => {
    return db.query.members.findMany({
      where: isNull(members.deletedAt),
      orderBy: [asc(members.name)],
      with: { user: { columns: { id: true, username: true, role: true } } },
    })
  })

export const createMember = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(input(z.object({ name, phone, joinDate: isoDate, ...loginFields })))
  .handler(async ({ data, context }) => {
    const userId = data.createAppUser ? await createLogin(data.username, data.password, context.user.id) : null

    const [member] = await db
      .insert(members)
      .values({
        name: data.name,
        phone: data.phone || null,
        joinDate: data.joinDate,
        userId,
        createdBy: context.user.id,
      })
      .returning()

    return member
  })

export const updateMember = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(
    input(
      z.object({
        id,
        name: name.optional(),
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

    const [existing] = await db.select().from(members).where(and(eq(members.id, id), isNull(members.deletedAt))).limit(1)
    if (!existing) throw new Error('Member not found')
    if (fields.banned && existing.userId === context.user.id) throw new Error("You can't ban yourself.")

    let userId: number | undefined
    if (createAppUser) {
      if (existing.userId) throw new Error('This member already has a login')
      userId = await createLogin(username, password, context.user.id)
    }

    const [updated] = await db
      .update(members)
      .set({ ...fields, ...(phone !== undefined && { phone: phone || null }), userId, updatedBy: context.user.id })
      .where(eq(members.id, id))
      .returning()
    return updated
  })

export const toggleMemberActive = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    const [member] = await db.select().from(members).where(eq(members.id, data.id)).limit(1)
    if (!member) throw new Error('Member not found')
    const [updated] = await db.update(members).set({ active: !member.active, updatedBy: context.user.id }).where(eq(members.id, data.id)).returning()
    return updated
  })

export const deleteMember = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(idInput)
  .handler(async ({ data, context }) => {
    await db.update(members).set({ deletedAt: new Date(), deletedBy: context.user.id }).where(eq(members.id, data.id))
    return { success: true }
  })
