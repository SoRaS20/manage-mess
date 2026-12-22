import { useEffect, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { zodResolver } from '@hookform/resolvers/zod'
import { ChevronDown, Send } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useMarkNotificationsRead, useMembers, useMessageAdmins, useNotifications, useSendAnnouncement, useSentNotices } from '@/api/hooks'
import type { Notification, SentNotice } from '@/api/types'
import { ConsentDialog } from '@/components/consent-dialog'
import { DeviceAlertsPrompt } from '@/components/device-alerts'
import { Acknowledge, Choice, DialogForm, Field } from '@/components/form'
import { Avatar, EmptyState, LoadingRows, PageHeader, Section } from '@/components/page'
import { QueryError } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { formatFullDate, timeAgo } from '@/lib/dates'
import { MAX_NOTICE_LENGTH } from '@/lib/notices'
import { useUser } from '@/lib/session'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/notifications')({
  component: NotificationsPage,
})

function NotificationsPage() {
  const isAdmin = useUser()?.role === 'ADMIN'
  const [view, setView] = useState<'received' | 'sent'>('received')
  const [writing, setWriting] = useState(false)
  const done = () => setWriting(false)

  return (
    <>
      <PageHeader title="Notifications">
        <Button onClick={() => setWriting(true)}>
          <Send /> {isAdmin ? 'Send a notice' : 'Message the admins'}
        </Button>
      </PageHeader>
      <DeviceAlertsPrompt />
      {isAdmin ? (
        <div className="mb-5 max-w-xs">
          <Choice label="Show" hideLabel fill options={[{ value: 'received', label: 'Received' }, { value: 'sent', label: 'Sent' }]} value={view} onChange={setView} />
        </div>
      ) : null}
      {view === 'sent' ? <Sent /> : <Received />}

      <Dialog open={writing} onOpenChange={setWriting} title={isAdmin ? 'Send a notice' : 'Message the admins'}>
        {isAdmin ? <AnnouncementForm onDone={done} /> : <MessageForm onDone={done} />}
      </Dialog>
    </>
  )
}

// ── Received ───────────────────────────────────────────

function Received() {
  const { data, isLoadingError, refetch } = useNotifications()
  const markRead = useMarkNotificationsRead()
  const navigate = useNavigate()
  const [openedAt] = useState(() => Date.now())
  const [answering, setAnswering] = useState<Notification | null>(null)

  // Seeing the list counts as reading it. Whatever was unread on arrival stays marked until the page is left.
  const hasUnread = data?.some((n) => n.readAt === null) ?? false
  const { mutate: markAllRead } = markRead
  useEffect(() => {
    if (hasUnread) markAllRead()
  }, [hasUnread, markAllRead])

  if (isLoadingError) return <Section><QueryError what="your notifications" onRetry={refetch} /></Section>
  if (!data) return <LoadingRows />
  if (data.length === 0) return <Section><EmptyState title="Nothing yet">You'll hear here when something needs you, or when your entries and balance change.</EmptyState></Section>

  const isNew = (n: Notification) => n.readAt === null || Date.parse(n.readAt) >= openedAt
  const open = (n: Notification) => {
    if (n.needsConsent && n.answer !== 'agreed') setAnswering(n)
    else if (n.page) void navigate({ to: n.page, search: { month: n.monthId ?? undefined } })
  }

  return (
    <>
      <Section>
        <ul>
          {data.map((n) => (
            <li key={n.id} className="border-b last:border-0">
              <NotificationRow notification={n} isNew={isNew(n)} onOpen={n.page || (n.needsConsent && n.answer !== 'agreed') ? () => open(n) : undefined} />
            </li>
          ))}
        </ul>
      </Section>
      {answering ? <ConsentDialog notification={answering} onClose={() => setAnswering(null)} /> : null}
    </>
  )
}

function NotificationRow({ notification: n, isNew, onOpen }: { notification: Notification; isNew: boolean; onOpen?: () => void }) {
  const rowClass = 'flex w-full items-start gap-3 px-4 py-3 text-left'
  const content = (
    <>
      <Avatar name={n.sender} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="truncate font-medium">{n.sender}</span>
          <span className="shrink-0 text-sm text-muted-foreground">{timeAgo(n.createdAt)}</span>
        </span>
        <span className="block break-words whitespace-pre-line">{n.body}</span>
        {n.needsConsent ? <AnswerLabel notification={n} /> : null}
      </span>
      {isNew ? <span role="img" aria-label="New" className="mt-2 size-2.5 shrink-0 rounded-full bg-primary" /> : null}
    </>
  )
  return onOpen ? (
    <button type="button" onClick={onOpen} className={cn(rowClass, 'hover:bg-muted/60 focus-visible:bg-muted focus-visible:outline-none')}>
      {content}
    </button>
  ) : (
    <div className={rowClass}>{content}</div>
  )
}

function AnswerLabel({ notification: { answer, answeredAt } }: { notification: Notification }) {
  if (answer === null || answeredAt === null) return <span className="mt-1 block text-sm font-medium text-warning">Tap to read and answer</span>
  return (
    <span className={cn('mt-1 block text-sm font-medium', answer === 'agreed' ? 'text-success' : 'text-destructive')}>
      {answer === 'agreed' ? `You agreed on ${formatFullDate(answeredAt)}` : `You didn't agree on ${formatFullDate(answeredAt)}. Tap to change your answer.`}
    </span>
  )
}

// ── Sent ───────────────────────────────────────────────

function Sent() {
  const { data, isLoadingError, refetch } = useSentNotices()
  if (isLoadingError) return <Section><QueryError what="sent notices" onRetry={refetch} /></Section>
  if (!data) return <LoadingRows />
  if (data.length === 0) return <Section><EmptyState title="Nothing sent yet">Notices you send and rule changes appear here, with who has read or agreed to them.</EmptyState></Section>
  return (
    <Section>
      {data.map((notice) => (
        <SentRow key={notice.id} notice={notice} />
      ))}
    </Section>
  )
}

type Recipient = SentNotice['recipients'][number]

function recipientStatus({ read, answer, answeredAt }: Recipient, needsConsent: boolean): string {
  if (!needsConsent) return read ? 'Read' : 'Not read yet'
  if (answer === null || answeredAt === null) return 'No answer yet'
  return `${answer === 'agreed' ? 'Agreed' : "Doesn't agree"}, ${formatFullDate(answeredAt)}`
}

function SentRow({ notice: { body, createdAt, needsConsent, recipients } }: { notice: SentNotice }) {
  const reached = recipients.filter((r) => (needsConsent ? r.answer === 'agreed' : r.read)).length
  const declined = recipients.filter((r) => r.answer === 'declined').length
  return (
    <details className="group border-b last:border-0">
      <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3 hover:bg-muted/60 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="line-clamp-3 break-words whitespace-pre-line group-open:line-clamp-none">{body}</span>
          <span className="mt-1 block text-sm text-muted-foreground">
            {timeAgo(createdAt)} · {needsConsent ? 'Agreed' : 'Read'}: {reached} of {recipients.length}
            {declined ? <span className="font-medium text-destructive"> · {declined} {declined === 1 ? "doesn't" : "don't"} agree</span> : null}
          </span>
        </span>
        <ChevronDown className="mt-1 size-5 shrink-0 text-muted-foreground group-open:rotate-180" />
      </summary>
      <ul className="px-4 pb-4 text-sm">
        {recipients.map((r) => (
          <li key={r.id} className="flex justify-between gap-4 py-1">
            <span className="truncate">{r.name}</span>
            <span className={cn('shrink-0 text-muted-foreground', r.answer === 'agreed' && 'text-success', r.answer === 'declined' && 'text-destructive')}>{recipientStatus(r, needsConsent)}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}

// ── Writing ────────────────────────────────────────────

const message = z.string().trim().min(2, 'Write a message').max(MAX_NOTICE_LENGTH, `Keep it under ${MAX_NOTICE_LENGTH} characters`)
const messageSchema = z.object({ body: message })
const announcementSchema = messageSchema.extend({ memberId: z.number(), needsConsent: z.boolean() })

const EVERYONE = 0

function AnnouncementForm({ onDone }: { onDone: () => void }) {
  const send = useSendAnnouncement()
  const user = useUser()
  const { data: members = [] } = useMembers()
  const form = useForm<z.infer<typeof announcementSchema>>({ resolver: zodResolver(announcementSchema), defaultValues: { body: '', memberId: EVERYONE, needsConsent: false } })
  const { memberId, needsConsent } = form.watch()
  // Only people who can sign in would see it.
  const people = members.filter((m) => m.user && !m.banned && m.id !== user?.memberId).map((m) => ({ value: m.id, label: m.name }))
  const error = form.formState.errors.body?.message

  return (
    <DialogForm
      submitLabel="Send"
      submitting={send.isPending}
      onSubmit={form.handleSubmit((values) => send.mutate({ ...values, memberId: values.memberId === EVERYONE ? null : values.memberId }, { onSuccess: onDone }))}
    >
      <Choice label="Who is it for?" options={[{ value: EVERYONE, label: 'Everyone' }, ...people]} value={memberId} onChange={(value) => form.setValue('memberId', value)} />
      <Field label="Message" error={error}>
        <Textarea maxLength={MAX_NOTICE_LENGTH} placeholder="Please pay your deposit by Friday." aria-invalid={!!error} {...form.register('body')} />
      </Field>
      <Acknowledge
        label="Ask them to read and agree"
        hint="It opens on their screen until they answer, and you can see who agreed."
        checked={needsConsent}
        onChange={(checked) => form.setValue('needsConsent', checked)}
      />
    </DialogForm>
  )
}

function MessageForm({ onDone }: { onDone: () => void }) {
  const send = useMessageAdmins()
  const form = useForm<z.infer<typeof messageSchema>>({ resolver: zodResolver(messageSchema), defaultValues: { body: '' } })
  const error = form.formState.errors.body?.message
  return (
    <DialogForm submitLabel="Send" submitting={send.isPending} onSubmit={form.handleSubmit((values) => send.mutate(values, { onSuccess: onDone }))}>
      <Field label="Message" hint="Every admin of your mess will see it." error={error}>
        <Textarea maxLength={MAX_NOTICE_LENGTH} placeholder="My deposit is missing." aria-invalid={!!error} {...form.register('body')} />
      </Field>
    </DialogForm>
  )
}
