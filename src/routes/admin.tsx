import { useState } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { zodResolver } from '@hookform/resolvers/zod'
import { Plus } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useAppOverview, useCreateInvite, useDeleteInvite, useResetManagerPassword } from '@/api/hooks'
import type { AppOverview } from '@/api/types'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DialogForm, Field } from '@/components/form'
import { Avatar, EmptyState, LoadingRows, PageHeader, Section } from '@/components/page'
import { QueryError } from '@/components/query-state'
import { ResetPasswordForm } from '@/components/reset-password-form'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { username } from '@/lib/account-rules'
import { formatFullDate } from '@/lib/dates'
import { MESS_TYPES } from '@/lib/mess-settings'
import { useUser } from '@/lib/session'

export const Route = createFileRoute('/admin')({
  beforeLoad: ({ context }) => {
    if (!context.user?.isAppAdmin) throw redirect({ to: '/' })
  },
  component: AdminPage,
})

type Invite = AppOverview['invites'][number]
type Mess = AppOverview['messes'][number]
type Manager = Mess['admins'][number]

function AdminPage() {
  const { data, isLoadingError, refetch } = useAppOverview()
  const [inviting, setInviting] = useState(false)

  return (
    <>
      <PageHeader title="Admin dashboard" description="Give usernames to new managers, and see every mess.">
        <Button size="lg" onClick={() => setInviting(true)}>
          <Plus /> Give a username
        </Button>
      </PageHeader>

      {data ? (
        <>
          <Section title={`Waiting to sign up (${data.invites.length})`}>
            {data.invites.length ? <InviteList invites={data.invites} /> : <EmptyState title="No usernames waiting">Give one to a manager so they can set up their mess.</EmptyState>}
          </Section>
          <Section title={`Messes (${data.messes.length})`}>
            <MessList messes={data.messes} />
          </Section>
        </>
      ) : isLoadingError ? (
        <QueryError what="the messes" onRetry={refetch} />
      ) : (
        <LoadingRows />
      )}

      <Dialog open={inviting} onOpenChange={setInviting} title="Give a username" description="It's reserved until they sign up, or until you take it back.">
        <InviteForm onDone={() => setInviting(false)} />
      </Dialog>
    </>
  )
}

function InviteList({ invites }: { invites: Invite[] }) {
  const remove = useDeleteInvite()
  const [removing, setRemoving] = useState<Invite>()
  return (
    <>
      <ul>
        {invites.map((invite) => (
          <li key={invite.id} className="flex items-center gap-3 border-b px-4 py-3 last:border-0">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{invite.username}</p>
              <p className="truncate text-sm text-muted-foreground">{[invite.note, `Given ${formatFullDate(invite.createdAt)}`].filter(Boolean).join(' · ')}</p>
            </div>
            <Button variant="outline" size="sm" aria-label={`Take back ${invite.username}`} onClick={() => setRemoving(invite)}>
              Take back
            </Button>
          </li>
        ))}
      </ul>
      {removing ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setRemoving(undefined)}
          title={`Take back "${removing.username}"?`}
          description="Nobody will be able to sign up with it any more. You can give it out again later."
          confirmLabel="Take back"
          destructive
          submitting={remove.isPending}
          onConfirm={() => remove.mutate(removing.id, { onSuccess: () => setRemoving(undefined) })}
        />
      ) : null}
    </>
  )
}

function MessList({ messes }: { messes: Mess[] }) {
  const myId = useUser()?.id
  const reset = useResetManagerPassword()
  const [resetting, setResetting] = useState<Manager>()
  const close = () => setResetting(undefined)
  return (
    <>
      <ul>
        {messes.map((mess) => (
          <li key={mess.id} className="flex gap-3 border-b px-4 py-3 last:border-0">
            <Avatar name={mess.name} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{mess.name}</p>
              <p className="text-sm break-words text-muted-foreground">
                {[MESS_TYPES[mess.type].label, `${mess.memberCount} ${mess.memberCount === 1 ? 'member' : 'members'}`, `Started ${formatFullDate(mess.createdAt)}`, mess.contact].filter(Boolean).join(' · ')}
              </p>
              <ul aria-label={`Who runs ${mess.name}`} className="mt-2 space-y-2">
                {mess.admins.map((manager) => (
                  <li key={manager.userId} className="flex min-h-9 items-center justify-between gap-3">
                    <span className="min-w-0 text-sm break-words">{`Run by ${manager.name} (${manager.username})`}</span>
                    {manager.userId === myId ? null : (
                      <Button variant="outline" size="sm" className="shrink-0" aria-label={`Reset ${manager.name}'s password`} onClick={() => setResetting(manager)}>
                        Reset password
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ul>
      {resetting ? (
        <Dialog open onOpenChange={(open) => !open && close()} title={`Reset ${resetting.name}'s password`}>
          <ResetPasswordForm submitting={reset.isPending} onReset={(password) => reset.mutate({ userId: resetting.userId, password }, { onSuccess: close })} />
        </Dialog>
      ) : null}
    </>
  )
}

const inviteSchema = z.object({ username, note: z.string().max(100, 'Keep the note under 100 characters') })

function InviteForm({ onDone }: { onDone: () => void }) {
  const create = useCreateInvite()
  const form = useForm<z.infer<typeof inviteSchema>>({ resolver: zodResolver(inviteSchema), defaultValues: { username: '', note: '' } })
  const { errors } = form.formState

  return (
    <DialogForm submitLabel="Give username" submitting={create.isPending} onSubmit={form.handleSubmit((values) => create.mutate(values, { onSuccess: onDone }))}>
      <Field label="Username" hint={`They enter it at ${window.location.origin}/start. Anyone who knows it can sign up with it, so pick one that's hard to guess.`} error={errors.username?.message}>
        <Input autoFocus autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!!errors.username} {...form.register('username')} />
      </Field>
      <Field label="Who is it for? (optional)" hint="Only you see this." error={errors.note?.message}>
        <Input autoComplete="off" placeholder="Karim, Green House" {...form.register('note')} />
      </Field>
    </DialogForm>
  )
}
