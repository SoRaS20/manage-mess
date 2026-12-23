import { and, eq, exists, inArray, isNull, ne, not, or, type SQL } from 'drizzle-orm'
import { db } from '../db'
import { members, notices, notifications, users } from '../db/schema'
import type { NoticePage, NoticeTopic } from '../lib/notices'
import { noticeTag } from '../lib/push'
import { logError } from './errors'
import { canSignIn, isAdmin, nameOf, ownProfile } from './people'
import { pushAlert } from './push'

/** Usually the signed-in user. The app admin sends to other messes, so only these two are needed. */
type Sender = { id: number; mess: { id: number } }

type Notice = {
  /** Reads on from the sender's name, which is shown above it: "Approved bazar of ৳450." */
  body: string
  page?: NoticePage
  monthId?: number
  topic?: NoticeTopic
  needsConsent?: boolean
}

// ── Who to tell ────────────────────────────────────────
// Conditions on a user and their member profile. The sender is always left out.

type Audience = SQL | undefined

export const everyone: Audience = undefined
export const admins: Audience = isAdmin
export const managersOf = (month: { managerId: number | null }): Audience => (month.managerId === null ? admins : or(admins, eq(members.id, month.managerId)))
export const memberIs = (...memberIds: number[]): Audience => inArray(members.id, memberIds)
export const userIs = (userId: number): Audience => eq(users.id, userId)

/** An unread notice on the same topic already tells them. */
const alreadyTold = (sender: Sender, { topic, monthId }: Notice) =>
  exists(
    db
      .select({ id: notifications.id })
      .from(notifications)
      .innerJoin(notices, eq(notices.id, notifications.noticeId))
      .where(
        and(
          eq(notifications.userId, users.id),
          isNull(notifications.readAt),
          eq(notices.createdBy, sender.id),
          eq(notices.topic, topic!),
          monthId === undefined ? undefined : eq(notices.monthId, monthId),
        ),
      ),
  )

/** Sends a notice, with a phone alert, to everyone in the sender's mess who matches and can sign in. Returns how many people got it. */
export async function send(sender: Sender, audience: Audience, notice: Notice): Promise<number> {
  const recipients = await db
    .select({ id: users.id })
    .from(users)
    .leftJoin(members, ownProfile)
    .where(
      and(
        eq(users.messId, sender.mess.id),
        ne(users.id, sender.id),
        canSignIn,
        audience,
        notice.topic === 'meals' ? not(alreadyTold(sender, notice)) : undefined,
      ),
    )
  if (recipients.length === 0) return 0

  const userIds = recipients.map(({ id }) => id)
  const noticeId = await db.transaction(async (tx) => {
    const [{ id }] = await tx
      .insert(notices)
      .values({ ...notice, messId: sender.mess.id, createdBy: sender.id })
      .returning({ id: notices.id })
    await tx.insert(notifications).values(userIds.map((userId) => ({ noticeId: id, userId })))
    return id
  })
  // Opens the list, not the notice's own page, because that's what marks it as read.
  await pushAlert(inArray(users.id, userIds), { title: await nameOf(sender.id), body: notice.body, url: '/notifications', tag: noticeTag(noticeId) })
  return recipients.length
}

/** Tells people about a change that has already been saved, so a problem here must not look like the change failed. */
export async function notify(sender: Sender, audience: Audience, notice: Notice): Promise<void> {
  try {
    await send(sender, audience, notice)
  } catch (error) {
    logError('notify', error)
  }
}
