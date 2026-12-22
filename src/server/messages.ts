import { createServerFn } from '@tanstack/react-start'
import { and, desc, eq, gt, gte, isNull, lt, ne, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { chatReads, members, messages, users } from '../db/schema'
import { GROUP_CHAT, MAX_MESSAGE_LENGTH } from '../lib/messages'
import { chatTag } from '../lib/push'
import { requireUser } from './middleware'
import { canSignIn, ownProfile, personName } from './people'
import { pushAlert } from './push'
import type { SessionUser } from './session'
import { id, input } from './validation'

const chat = z.literal(GROUP_CHAT).or(id)

const PAGE_SIZE = 40
const ALERT_LENGTH = 200

/**
 * The only messages a user may ever read: the mess's group chat, and private ones they sent or received.
 * Admins get no exception. Everything that reads messages has to include this.
 */
const readableBy = (user: SessionUser) => and(eq(messages.messId, user.mess.id), or(isNull(messages.recipientId), eq(messages.senderId, user.id), eq(messages.recipientId, user.id)))

/**
 * Which of the user's chats a message belongs to. Written into the query rather than passed as a parameter,
 * because Postgres only accepts it for grouping when every use is identical. Both values are our own numbers.
 */
function chatOf(user: SessionUser) {
  const [group, me] = [sql.raw(String(GROUP_CHAT)), sql.raw(String(user.id))]
  return sql<number>`CASE WHEN ${messages.recipientId} IS NULL THEN ${group} WHEN ${messages.senderId} = ${me} THEN ${messages.recipientId} ELSE ${messages.senderId} END`
}

const inChat = (user: SessionUser, chatId: number) =>
  chatId === GROUP_CHAT
    ? isNull(messages.recipientId)
    : or(and(eq(messages.senderId, user.id), eq(messages.recipientId, chatId)), and(eq(messages.senderId, chatId), eq(messages.recipientId, user.id)))

async function latestByChat(user: SessionUser) {
  const chatId = chatOf(user)
  const rows = await db
    .selectDistinctOn([chatId], { chatId, id: messages.id, body: messages.body, senderId: messages.senderId, senderName: personName, createdAt: messages.createdAt })
    .from(messages)
    .innerJoin(users, eq(users.id, messages.senderId))
    .leftJoin(members, ownProfile)
    .where(readableBy(user))
    .orderBy(chatId, desc(messages.id))
  return new Map(rows.map((r) => [r.chatId, r]))
}

async function unreadByChat(user: SessionUser): Promise<Map<number, number>> {
  const chatId = chatOf(user)
  const rows = await db
    .select({ chatId, count: sql<number>`COUNT(*)::int` })
    .from(messages)
    .innerJoin(users, eq(users.id, user.id))
    .leftJoin(chatReads, and(eq(chatReads.userId, user.id), eq(chatReads.chatId, chatId)))
    // What was said before someone joined isn't news to them.
    .where(and(readableBy(user), ne(messages.senderId, user.id), gt(messages.id, sql`COALESCE(${chatReads.lastReadId}, 0)`), gte(messages.createdAt, users.createdAt)))
    .groupBy(chatId)
  return new Map(rows.map((r) => [r.chatId, r.count]))
}

/** The group chat, everyone the user can write to, and anyone they already have messages with. */
export const listChats = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(() => ({}))
  .handler(async ({ context: { user } }) => {
    const [people, latest, unread] = await Promise.all([
      db
        .select({ id: users.id, name: personName, canReply: sql<boolean>`COALESCE((${canSignIn}), false)` })
        .from(users)
        .leftJoin(members, ownProfile)
        .where(and(eq(users.messId, user.mess.id), ne(users.id, user.id))),
      latestByChat(user),
      unreadByChat(user),
    ])

    return [{ id: GROUP_CHAT, name: 'Everyone', canReply: true }, ...people]
      .filter((c) => c.canReply || latest.has(c.id))
      .map((c) => {
        const last = latest.get(c.id)
        return {
          ...c,
          unread: unread.get(c.id) ?? 0,
          last: last ? { id: last.id, body: last.body, senderName: last.senderName, isMine: last.senderId === user.id, createdAt: last.createdAt.toISOString() } : null,
        }
      })
  })

/** One page of a chat, newest first. `before` asks for the page above it. */
export const listMessages = createServerFn({ method: 'GET' as const })
  .middleware([requireUser])
  .validator(input(z.object({ chatId: chat, before: id.optional() })))
  .handler(async ({ data: { chatId, before }, context: { user } }) => {
    const rows = await db
      .select({ id: messages.id, body: messages.body, senderId: messages.senderId, senderName: personName, createdAt: messages.createdAt })
      .from(messages)
      .innerJoin(users, eq(users.id, messages.senderId))
      .leftJoin(members, ownProfile)
      .where(and(readableBy(user), inChat(user, chatId), before === undefined ? undefined : lt(messages.id, before)))
      .orderBy(desc(messages.id))
      .limit(PAGE_SIZE + 1)
    return {
      messages: rows.slice(0, PAGE_SIZE).map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
      hasEarlier: rows.length > PAGE_SIZE,
    }
  })

/** An alert for everyone the message is for. */
async function alertAbout(sender: SessionUser, chatId: number, body: string) {
  const [{ name }] = await db.select({ name: personName }).from(users).leftJoin(members, ownProfile).where(eq(users.id, sender.id))
  const toGroup = chatId === GROUP_CHAT
  // To the person receiving it, a private chat goes by the sender's ID.
  const theirChat = toGroup ? GROUP_CHAT : sender.id
  await pushAlert(toGroup ? and(eq(users.messId, sender.mess.id), ne(users.id, sender.id)) : eq(users.id, chatId), {
    title: toGroup ? `${name} to everyone` : name,
    body: body.length > ALERT_LENGTH ? `${body.slice(0, ALERT_LENGTH)}…` : body,
    url: `/messages?chat=${theirChat}`,
    tag: chatTag(theirChat),
  })
}

export const sendMessage = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ chatId: chat, body: z.string().trim().min(1, 'Write a message').max(MAX_MESSAGE_LENGTH, `Keep the message under ${MAX_MESSAGE_LENGTH} characters`) })))
  .handler(async ({ data: { chatId, body }, context: { user } }) => {
    if (chatId !== GROUP_CHAT) {
      const [person] = await db
        .select({ id: users.id })
        .from(users)
        .leftJoin(members, ownProfile)
        .where(and(eq(users.id, chatId), eq(users.messId, user.mess.id), ne(users.id, user.id), canSignIn))
        .limit(1)
      if (!person) throw new Error("You can't send messages to this person.")
    }
    const [sent] = await db
      .insert(messages)
      .values({ messId: user.mess.id, senderId: user.id, recipientId: chatId === GROUP_CHAT ? null : chatId, body })
      .returning({ id: messages.id })
    await alertAbout(user, chatId, body)
    return sent
  })

/** Remembers how far the user has read. It never moves back, even if requests arrive out of order. */
export const markChatRead = createServerFn({ method: 'POST' as const })
  .middleware([requireUser])
  .validator(input(z.object({ chatId: chat, lastReadId: id })))
  .handler(async ({ data, context }) => {
    await db
      .insert(chatReads)
      .values({ userId: context.user.id, ...data })
      .onConflictDoUpdate({ target: [chatReads.userId, chatReads.chatId], set: { lastReadId: sql`GREATEST(${chatReads.lastReadId}, ${data.lastReadId})` } })
    return { success: true }
  })
