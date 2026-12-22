import { useEffect, useState, type KeyboardEvent } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeft, SendHorizontal, Users } from 'lucide-react'
import { useChat, useChats, useMarkChatRead, useSendMessage } from '@/api/hooks'
import type { Chat, Message } from '@/api/types'
import { DeviceAlertsPrompt } from '@/components/device-alerts'
import { Avatar, EmptyState, LoadingRows, PageHeader, Section } from '@/components/page'
import { QueryError } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { dayIn, formatRelativeDay, formatTime, timeAgo } from '@/lib/dates'
import { useMess, useToday } from '@/lib/mess'
import { GROUP_CHAT, MAX_MESSAGE_LENGTH } from '@/lib/messages'
import { useUser } from '@/lib/session'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/messages')({
  // Whose chat is open: a user ID, or 0 for the group.
  validateSearch: (search: Record<string, unknown>): { chat?: number } => {
    const chat = Number(search.chat ?? Number.NaN)
    return { chat: Number.isInteger(chat) && chat >= GROUP_CHAT ? chat : undefined }
  },
  component: MessagesPage,
})

/** The list and the open chat sit side by side, except on phones, which show one at a time. */
function MessagesPage() {
  const { chat: openId } = Route.useSearch()
  const { data: chats, isLoadingError, refetch } = useChats()

  if (isLoadingError) return <><PageHeader title="Messages" /><Section><QueryError what="your messages" onRetry={refetch} /></Section></>
  if (!chats) return <><PageHeader title="Messages" /><LoadingRows /></>

  const open = chats.find((c) => c.id === openId)
  return (
    <div className="md:grid md:grid-cols-[18rem_minmax(0,1fr)] md:gap-6">
      <div className={cn(open && 'hidden md:block')}>
        <PageHeader title="Messages" />
        <DeviceAlertsPrompt />
        <ChatList chats={chats} openId={open?.id} />
      </div>
      {open ? (
        <ChatThread key={open.id} chat={open} />
      ) : (
        <p className="hidden self-center text-center text-muted-foreground md:block">Choose a chat to read or write messages.</p>
      )}
    </div>
  )
}

/** The group first, then whoever wrote last, then everyone else by name. */
const sortChats = (chats: Chat[]) =>
  [...chats].sort((a, b) => Number(b.id === GROUP_CHAT) - Number(a.id === GROUP_CHAT) || (b.last?.id ?? 0) - (a.last?.id ?? 0) || a.name.localeCompare(b.name))

function ChatAvatar({ chat }: { chat: Chat }) {
  if (chat.id !== GROUP_CHAT) return <Avatar name={chat.name} />
  return (
    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
      <Users className="size-5" />
    </span>
  )
}

function ChatList({ chats, openId }: { chats: Chat[]; openId: number | undefined }) {
  return (
    <Section>
      <ul>
        {sortChats(chats).map((chat) => (
          <li key={chat.id} className="border-b last:border-0">
            <Link
              to="/messages"
              search={{ chat: chat.id }}
              aria-current={chat.id === openId || undefined}
              className="flex items-center gap-3 px-4 py-3 hover:bg-muted/60 focus-visible:bg-muted focus-visible:outline-none aria-[current]:bg-accent"
            >
              <ChatAvatar chat={chat} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium">{chat.name}</span>
                  {chat.last ? <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(chat.last.createdAt)}</span> : null}
                </span>
                <span className={cn('block truncate text-sm', chat.unread ? 'font-medium' : 'text-muted-foreground')}>
                  {chat.last ? `${chat.last.isMine ? 'You' : chat.last.senderName}: ${chat.last.body}` : chat.id === GROUP_CHAT ? 'Everyone in the mess can read this' : 'No messages yet'}
                </span>
              </span>
              {chat.unread ? (
                <span aria-label={`${chat.unread} new`} role="img" className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums">
                  {chat.unread}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
      {chats.length === 1 ? <EmptyState title="Nobody else has a login yet">Once other members can sign in, they appear here.</EmptyState> : null}
    </Section>
  )
}

function ChatThread({ chat }: { chat: Chat }) {
  const { data, isLoadingError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useChat(chat.id)
  const { mutate: markRead } = useMarkChatRead()
  const messages = data?.pages.flatMap((page) => page.messages)
  const newestId = messages?.[0]?.id

  useEffect(() => {
    if (newestId !== undefined) markRead({ chatId: chat.id, lastReadId: newestId })
  }, [chat.id, newestId, markRead])

  return (
    <section aria-label={`Chat with ${chat.name}`} className="-mb-8 flex h-[calc(100dvh-9.5rem)] flex-col overflow-hidden rounded-2xl border bg-card md:mb-0 md:h-[calc(100dvh-5rem)]">
      <header className="flex items-center gap-3 border-b px-3 py-2.5 md:px-4">
        <Link to="/messages" search={{}} aria-label="Back to all chats" className="flex size-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted md:hidden">
          <ArrowLeft className="size-5" />
        </Link>
        <ChatAvatar chat={chat} />
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{chat.name}</h2>
          <p className="truncate text-sm text-muted-foreground">{chat.id === GROUP_CHAT ? 'Everyone in the mess can read this' : 'Private, between the two of you'}</p>
        </div>
      </header>

      {/* Reversed, so it opens on the newest message and stays there without any scrolling code. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-3 md:px-4">
        <div className="py-3">
          {isLoadingError ? (
            <QueryError what="this chat" onRetry={refetch} />
          ) : !messages ? (
            <LoadingRows rows={3} />
          ) : messages.length === 0 ? (
            <EmptyState title="No messages yet">Write the first one below.</EmptyState>
          ) : (
            <>
              {hasNextPage ? (
                <div className="pb-3 text-center">
                  <Button variant="outline" size="sm" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
                    Show earlier messages
                  </Button>
                </div>
              ) : null}
              <MessageList messages={[...messages].reverse()} showNames={chat.id === GROUP_CHAT} />
            </>
          )}
        </div>
      </div>

      {chat.canReply ? <Composer chat={chat} /> : <p className="border-t px-4 py-4 text-center text-sm text-muted-foreground">{chat.name} can no longer sign in, so you can't write to them.</p>}
    </section>
  )
}

/** Oldest first, with a heading for each day. */
function MessageList({ messages, showNames }: { messages: Message[]; showNames: boolean }) {
  const myId = useUser()?.id
  const { timeZone } = useMess().settings
  const today = useToday()

  return (
    <ol className="space-y-1.5">
      {messages.map((message, i) => {
        const previous = messages[i - 1]
        const day = dayIn(timeZone, new Date(message.createdAt))
        const startsDay = !previous || dayIn(timeZone, new Date(previous.createdAt)) !== day
        const isMine = message.senderId === myId
        const showName = showNames && !isMine && (startsDay || previous.senderId !== message.senderId)
        return (
          <li key={message.id}>
            {startsDay ? <p className="py-3 text-center text-xs font-medium text-muted-foreground">{formatRelativeDay(day, today)}</p> : null}
            <div className={cn('flex flex-col', isMine ? 'items-end' : 'items-start')}>
              {showName ? <p className="mt-1.5 mb-0.5 px-1 text-sm font-medium text-muted-foreground">{message.senderName}</p> : null}
              <div className={cn('max-w-[85%] rounded-2xl px-3.5 py-2', isMine ? 'rounded-br-md bg-primary text-primary-foreground' : 'rounded-bl-md bg-muted')}>
                <span className="sr-only">{isMine ? 'You' : message.senderName}: </span>
                <span className="break-words whitespace-pre-wrap [overflow-wrap:anywhere]">{message.body}</span>
                <time dateTime={message.createdAt} className={cn('mt-0.5 block text-right text-xs', isMine ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                  {formatTime(message.createdAt, timeZone)}
                </time>
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function Composer({ chat }: { chat: Chat }) {
  const send = useSendMessage(chat.id)
  const [draft, setDraft] = useState('')
  const canSend = draft.trim() !== '' && !send.isPending

  // The draft is cleared only once it's sent, so a failed message is never lost.
  const submit = () => {
    if (canSend) send.mutate(draft, { onSuccess: () => setDraft('') })
  }

  // On a touch keyboard Enter starts a new line, because Shift + Enter isn't possible there.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || window.matchMedia('(pointer: coarse)').matches) return
    e.preventDefault()
    submit()
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="flex items-end gap-2 border-t p-3"
    >
      <Textarea
        aria-label={`Message to ${chat.name}`}
        placeholder="Write a message"
        rows={1}
        maxLength={MAX_MESSAGE_LENGTH}
        value={draft}
        readOnly={send.isPending}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        className="field-sizing-content max-h-36 min-h-11 resize-none"
      />
      <Button type="submit" size="icon" className="size-11 shrink-0" aria-label="Send" disabled={!canSend}>
        <SendHorizontal />
      </Button>
    </form>
  )
}
