import { createServerFn } from '@tanstack/react-start'
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { members, notices, notifications, users } from '../db/schema'
import { MAX_NOTICE_LENGTH } from '../lib/notices'
import { requireAdmin, requireUser } from './middleware'
import { admins, everyone, memberIs, notify, send } from './notify'
import { assertOwnMembers } from './utils'
import { id, input } from './validation'

const body = z.string().trim().min(2, 'Write a message').max(MAX_NOTICE_LENGTH, `Keep the message under ${MAX_NOTICE_LENGTH} characters`)

/** People are shown by their member name. Admins without a profile have only a username. */
const personName = sql<string>`COALESCE(${members.name}, ${users.username})`

const RECEIVED_SHOWN = 50
const SENT_SHOWN = 30

export const listNotifications = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(() => ({}))
  .handler(async ({ context }) => {
    const unanswered = and(eq(notices.needsConsent, true), isNull(notifications.answer))
    const rows = await db
      .select({
        id: notifications.id,
        body: notices.body,
        page: notices.page,
        monthId: notices.monthId,
        needsConsent: notices.needsConsent,
        sender: personName,
        createdAt: notices.createdAt,
        readAt: notifications.readAt,
        answer: notifications.answer,
        answeredAt: notifications.answeredAt,
      })
      .from(notifications)
      .innerJoin(notices, eq(notices.id, notifications.noticeId))
      .innerJoin(users, eq(users.id, notices.createdBy))
      .leftJoin(members, and(eq(members.userId, users.id), isNull(members.deletedAt)))
      .where(eq(notifications.userId, context.user.id))
      // Anything still to be answered always makes the list, however old it is.
      .orderBy(sql`(${unanswered}) DESC`, desc(notifications.id))
      .limit(RECEIVED_SHOWN)

    return rows
      .sort((a, b) => b.id - a.id)
      .map((n) => ({ ...n, createdAt: n.createdAt.toISOString(), readAt: n.readAt?.toISOString() ?? null, answeredAt: n.answeredAt?.toISOString() ?? null }))
  })

export const markNotificationsRead = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, context.user.id), isNull(notifications.readAt)))
    return { success: true }
  })

/** Records whether someone agrees. Agreeing is final, but a "no" can still become a "yes". */
export const answerNotice = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ id, answer: z.enum(['agreed', 'declined']) })))
  .handler(async ({ data, context }) => {
    const mine = and(eq(notifications.id, data.id), eq(notifications.userId, context.user.id))
    const [found] = await db
      .select({ body: notices.body, needsConsent: notices.needsConsent, answer: notifications.answer })
      .from(notifications)
      .innerJoin(notices, eq(notices.id, notifications.noticeId))
      .where(mine)
      .limit(1)
    if (!found?.needsConsent) throw new Error('This notice no longer needs an answer.')
    if (found.answer === 'agreed') throw new Error('You already agreed to this.')

    const now = new Date()
    await db.update(notifications).set({ answer: data.answer, answeredAt: now, readAt: now }).where(mine)
    if (data.answer === 'declined' && found.answer !== 'declined') {
      const subject = found.body.length > 120 ? `${found.body.slice(0, 120)}…` : found.body
      await notify(context.user, admins, { body: `Doesn't agree with this notice:\n“${subject}”` })
    }
    return { success: true }
  })

/** From an admin to one member, or to everyone. */
export const sendAnnouncement = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(input(z.object({ body, memberId: id.nullable(), needsConsent: z.boolean() })))
  .handler(async ({ data: { memberId, ...notice }, context }) => {
    if (memberId !== null) await assertOwnMembers(context.user, [memberId])
    const count = await send(context.user, memberId === null ? everyone : memberIs(memberId), { ...notice, topic: 'announcement' })
    if (count === 0) throw new Error(memberId === null ? 'Nobody else has a login yet.' : "They don't have a login, so they can't see notices.")
    return { count }
  })

/** From anyone to the mess's admins. */
export const messageAdmins = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ body })))
  .handler(async ({ data, context }) => {
    const count = await send(context.user, admins, data)
    if (count === 0) throw new Error('There is no other admin to message.')
    return { count }
  })

/** Announcements and rule changes, with who has read or agreed to them. Every admin sees them all. */
export const listSentNotices = createServerFn({ method: 'GET' as const })
  .middleware([requireAdmin])
  .validator(() => ({}))
  .handler(async ({ context }) => {
    const sent = await db
      .select({ id: notices.id, body: notices.body, needsConsent: notices.needsConsent, createdAt: notices.createdAt })
      .from(notices)
      .where(and(eq(notices.messId, context.user.mess.id), inArray(notices.topic, ['announcement', 'rules'])))
      .orderBy(desc(notices.id))
      .limit(SENT_SHOWN)
    if (sent.length === 0) return []

    const recipients = await db
      .select({ noticeId: notifications.noticeId, id: notifications.id, name: personName, readAt: notifications.readAt, answer: notifications.answer, answeredAt: notifications.answeredAt })
      .from(notifications)
      .innerJoin(users, eq(users.id, notifications.userId))
      .leftJoin(members, and(eq(members.userId, users.id), isNull(members.deletedAt)))
      .where(inArray(notifications.noticeId, sent.map((n) => n.id)))
      .orderBy(asc(personName))

    return sent.map((notice) => ({
      ...notice,
      createdAt: notice.createdAt.toISOString(),
      recipients: recipients
        .filter((r) => r.noticeId === notice.id)
        .map(({ id, name, readAt, answer, answeredAt }) => ({ id, name, read: readAt !== null, answer, answeredAt: answeredAt?.toISOString() ?? null })),
    }))
  })
