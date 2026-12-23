import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { ChevronRight, Plus } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useCreateMember, useMembers, useResetPassword, useSetMemberAdmin, useToggleMemberActive, useUpdateMember } from '@/api/hooks'
import type { Member } from '@/api/types'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DialogForm, Field } from '@/components/form'
import { Avatar, EmptyState, LoadingRows, PageHeader, Section } from '@/components/page'
import { QueryError } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { isPhone } from '@/lib/account-rules'
import { useToday } from '@/lib/mess'
import { useUser } from '@/lib/session'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/members')({
  component: MembersPage,
})

const isCurrent = (m: Member) => m.active && !m.banned

function MembersPage() {
  const { data: members, isLoadingError, refetch } = useMembers()
  const isAdmin = useUser()?.role === 'ADMIN'
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [resetting, setResetting] = useState(false)

  const openForm = (id: number | null) => {
    setEditingId(id)
    setResetting(false)
    setOpen(true)
  }

  if (isLoadingError) return <><PageHeader title="Members" /><Section><QueryError what="members" onRetry={refetch} /></Section></>
  if (!members) return <><PageHeader title="Members" /><LoadingRows /></>

  const current = members.filter(isCurrent)
  const past = members.filter((m) => !isCurrent(m))
  // Looked up fresh, so the form shows the change after pausing or banning.
  const editing = members.find((m) => m.id === editingId) ?? null
  const onSelect = isAdmin ? (m: Member) => openForm(m.id) : undefined

  return (
    <>
      <PageHeader title="Members" description={`${current.length} in the mess now`}>
        {isAdmin ? (
          <Button onClick={() => openForm(null)}>
            <Plus /> Add member
          </Button>
        ) : null}
      </PageHeader>
      <Section>
        {current.length ? <MemberList members={current} onSelect={onSelect} /> : <EmptyState title="No members yet">{isAdmin ? 'Add the first one to get started.' : null}</EmptyState>}
      </Section>
      {past.length ? (
        <Section title="Not active">
          <MemberList members={past} onSelect={onSelect} />
        </Section>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen} title={editing ? (resetting ? `Reset ${editing.name}'s password` : editing.name) : 'Add member'}>
        {editing && resetting ? (
          <ResetPasswordForm member={editing} onDone={() => setOpen(false)} />
        ) : (
          <MemberForm key={editingId ?? 'new'} member={editing} onResetPassword={() => setResetting(true)} onDone={() => setOpen(false)} />
        )}
      </Dialog>
    </>
  )
}

function MemberList({ members, onSelect }: { members: Member[]; onSelect?: (member: Member) => void }) {
  const rowClass = 'flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left'
  return (
    <ul>
      {members.map((m) => {
        const content = (
          <>
            <Avatar name={m.name} className={cn(!isCurrent(m) && 'bg-muted text-muted-foreground')} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{m.name}</span>
              <span className="block truncate text-sm text-muted-foreground">
                {[m.banned ? 'Banned' : m.active ? null : 'Paused', m.phone, m.user?.role === 'ADMIN' ? 'Admin' : null, m.user ? `Signs in as ${m.user.username}` : 'No login'].filter(Boolean).join(' · ')}
              </span>
            </span>
          </>
        )
        return (
          <li key={m.id} className="flex border-b last:border-0">
            {onSelect ? (
              <button type="button" onClick={() => onSelect(m)} className={cn(rowClass, 'hover:bg-muted/60 focus-visible:bg-muted focus-visible:outline-none')}>
                {content}
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
              </button>
            ) : (
              <div className={rowClass}>{content}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

const MIN_PASSWORD = 'Use at least 6 characters'

const memberSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter at least 2 letters').max(100, 'Keep the name under 100 letters'),
    phone: z.string().refine((v) => !v || isPhone(v), 'Enter a phone number, such as 01712345678'),
    joinDate: z.string().min(1, 'Choose a date'),
    createAppUser: z.boolean(),
    username: z.string(),
    password: z.string(),
  })
  .refine((v) => !v.createAppUser || v.username.trim().length >= 3, { message: 'Use at least 3 characters', path: ['username'] })
  .refine((v) => !v.createAppUser || v.password.length >= 6, { message: MIN_PASSWORD, path: ['password'] })

function MemberForm({ member, onResetPassword, onDone }: { member: Member | null; onResetPassword: () => void; onDone: () => void }) {
  const create = useCreateMember()
  const update = useUpdateMember()
  const today = useToday()
  const myMemberId = useUser()?.memberId
  const form = useForm<z.infer<typeof memberSchema>>({
    resolver: zodResolver(memberSchema),
    defaultValues: {
      name: member?.name ?? '',
      phone: member?.phone ?? '',
      joinDate: member?.joinDate ?? today,
      createAppUser: false,
      username: '',
      password: '',
    },
  })
  const { errors } = form.formState

  return (
    <DialogForm
      submitLabel={member ? 'Save changes' : 'Add member'}
      submitting={create.isPending || update.isPending}
      onSubmit={form.handleSubmit(async (values) => {
        await (member ? update.mutateAsync({ id: member.id, ...values }) : create.mutateAsync(values))
        onDone()
      })}
    >
      <Field label="Name" error={errors.name?.message}>
        <Input autoFocus={!member} autoComplete="off" aria-invalid={!!errors.name} {...form.register('name')} />
      </Field>
      <Field label="Phone (optional)" error={errors.phone?.message}>
        <Input type="tel" autoComplete="off" aria-invalid={!!errors.phone} {...form.register('phone')} />
      </Field>
      <Field label="Joined on" error={errors.joinDate?.message}>
        <Input type="date" {...form.register('joinDate')} />
      </Field>

      {member?.user ? (
        <div className="flex min-h-9 items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm text-muted-foreground">Signs in as {member.user.username}</p>
          {member.id === myMemberId ? null : (
            <Button type="button" variant="outline" size="sm" onClick={onResetPassword}>
              Reset password
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-4 rounded-xl bg-muted p-4">
          <label className="flex cursor-pointer items-center gap-3 font-medium">
            <input type="checkbox" className="size-5 accent-primary" {...form.register('createAppUser')} />
            Let them sign in to this app
          </label>
          {form.watch('createAppUser') ? (
            <>
              <Field label="Username" error={errors.username?.message}>
                <Input autoComplete="off" autoCapitalize="none" aria-invalid={!!errors.username} {...form.register('username')} />
              </Field>
              <Field label="Password" hint="Share it with them. They can change it later." error={errors.password?.message}>
                <Input autoComplete="off" autoCapitalize="none" aria-invalid={!!errors.password} {...form.register('password')} />
              </Field>
            </>
          ) : null}
        </div>
      )}

      {member ? <MemberStatus member={member} /> : null}
    </DialogForm>
  )
}

const resetSchema = z.object({ password: z.string().min(6, MIN_PASSWORD) })

/** Shows the password as it is typed, because the admin has to pass it on. */
function ResetPasswordForm({ member, onDone }: { member: Member; onDone: () => void }) {
  const reset = useResetPassword()
  const form = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema), defaultValues: { password: '' } })
  const error = form.formState.errors.password?.message

  return (
    <DialogForm
      submitLabel="Reset password"
      submitting={reset.isPending}
      onSubmit={form.handleSubmit(({ password }) => reset.mutate({ id: member.id, password }, { onSuccess: onDone }))}
    >
      <Field label="New password" hint="They'll be signed out everywhere. Share it with them, and they can change it in Account." error={error}>
        <Input autoFocus autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!!error} {...form.register('password')} />
      </Field>
    </DialogForm>
  )
}

function MemberStatus({ member }: { member: Member }) {
  const toggleActive = useToggleMemberActive()
  const update = useUpdateMember()
  const setAdmin = useSetMemberAdmin()
  const [confirming, setConfirming] = useState<'ban' | 'admin' | null>(null)
  const closeConfirm = (open: boolean) => !open && setConfirming(null)
  const isMe = useUser()?.memberId === member.id
  const busy = toggleActive.isPending || update.isPending || setAdmin.isPending

  return (
    <div className="space-y-3 border-t pt-5">
      {member.banned ? (
        <>
          <p className="text-sm text-muted-foreground">Banned. They can't sign in or be given meals.</p>
          <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => update.mutate({ id: member.id, banned: false })}>
            Remove ban
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {member.active ? 'Pause someone who is away or has left. They stop sharing bills unless they ate this month.' : "Paused. They don't share bills unless they ate this month."}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" disabled={busy} onClick={() => toggleActive.mutate(member.id)}>
              {member.active ? 'Pause' : 'Make active'}
            </Button>
            {isMe ? null : (
              <Button type="button" variant="destructive" className="flex-1" disabled={busy} onClick={() => setConfirming('ban')}>
                Ban
              </Button>
            )}
          </div>
          {member.user && !isMe ? (
            <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => (member.user?.role === 'ADMIN' ? setAdmin.mutate({ id: member.id, admin: false }) : setConfirming('admin'))}>
              {member.user.role === 'ADMIN' ? 'Remove as admin' : 'Make admin'}
            </Button>
          ) : null}
        </>
      )}
      <ConfirmDialog
        open={confirming === 'ban'}
        onOpenChange={closeConfirm}
        title={`Ban ${member.name}?`}
        description="They will be signed out and paused. Their past records stay."
        confirmLabel="Ban"
        destructive
        submitting={update.isPending}
        onConfirm={async () => {
          await update.mutateAsync({ id: member.id, banned: true, active: false })
          setConfirming(null)
        }}
      />
      <ConfirmDialog
        open={confirming === 'admin'}
        onOpenChange={closeConfirm}
        title={`Make ${member.name} an admin?`}
        description="They can do everything you can: change settings, close or delete months, ban members and reset passwords, including yours."
        acknowledge={`I trust ${member.name} with this`}
        confirmLabel="Make admin"
        submitting={setAdmin.isPending}
        onConfirm={() => setAdmin.mutate({ id: member.id, admin: true }, { onSuccess: () => setConfirming(null) })}
      />
    </div>
  )
}
