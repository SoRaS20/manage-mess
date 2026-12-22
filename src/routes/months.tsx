import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Lock, LockOpen, Pencil, Plus, Trash2, UserRound } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useCreateMonth, useDeleteMonth, useMembers, useSetManager, useSetMonthClosed, useUpdateMonth, useWaiting } from '@/api/hooks'
import type { Month } from '@/api/types'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Choice, DialogForm, Field } from '@/components/form'
import { EmptyState, LoadingRows, PageHeader, Section } from '@/components/page'
import { QueryError } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MONTH_NAMES, monthLabel } from '@/lib/format'
import { sortMonths, useSelectedMonth } from '@/lib/month'
import { monthOf } from '@/lib/dates'
import { useToday } from '@/lib/mess'
import { useUser } from '@/lib/session'

export const Route = createFileRoute('/months')({
  component: MonthsPage,
})

type MonthAction = { kind: 'new' } | { kind: 'edit' | 'manager' | 'close' | 'reopen' | 'delete'; month: Month }

/** The month after the newest one, or the current month when starting out. */
function nextMonth(months: Month[], today: string): ReturnType<typeof monthOf> {
  const latest = sortMonths(months)[0]
  if (!latest) return monthOf(today)
  return latest.monthNo === 12 ? { year: latest.year + 1, monthNo: 1 } : { year: latest.year, monthNo: latest.monthNo + 1 }
}

function MonthsPage() {
  const { months, isLoadingError, refetch } = useSelectedMonth()
  const isAdmin = useUser()?.role === 'ADMIN'
  const today = useToday()
  const navigate = useNavigate()
  const reopen = useSetMonthClosed()
  const remove = useDeleteMonth()
  const [action, setAction] = useState<MonthAction | null>(null)
  const done = () => setAction(null)

  if (isLoadingError) return <><PageHeader title="Months" /><Section><QueryError what="months" onRetry={refetch} /></Section></>
  if (!months) return <><PageHeader title="Months" /><LoadingRows /></>

  const target = action && 'month' in action ? action.month : null

  return (
    <>
      <PageHeader title="Months" description="Each month has its own meals, money and manager.">
        {isAdmin ? (
          <Button onClick={() => setAction({ kind: 'new' })}>
            <Plus /> Start {MONTH_NAMES[nextMonth(months, today).monthNo - 1]}
          </Button>
        ) : null}
      </PageHeader>
      <Section>
        {months.length === 0 ? (
          <EmptyState title="No months yet">{isAdmin ? 'Start one to begin adding meals and bazar.' : 'Ask an admin to start one.'}</EmptyState>
        ) : (
          <ul>
            {sortMonths(months).map((month) => (
              <li key={month.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b px-4 py-4 last:border-0">
                <button type="button" className="group min-w-full flex-1 text-left sm:min-w-0" onClick={() => void navigate({ to: '/', search: { month: month.id } })}>
                  <span className="flex items-center gap-2 font-semibold group-hover:underline">
                    {monthLabel(month)}
                    {month.closed ? <Lock aria-label="Closed" className="size-4 text-muted-foreground" /> : null}
                  </span>
                  <span className="text-sm text-muted-foreground">{month.manager ? `Manager: ${month.manager.name}` : 'No manager'}</span>
                </button>
                {isAdmin ? (
                  <div className="flex flex-wrap gap-2">
                    {month.closed ? (
                      <Button variant="outline" size="sm" onClick={() => setAction({ kind: 'reopen', month })}>
                        <LockOpen /> Reopen
                      </Button>
                    ) : (
                      <>
                        <Button variant="outline" size="sm" onClick={() => setAction({ kind: 'manager', month })}>
                          <UserRound /> {month.manager ? 'Change manager' : 'Choose manager'}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setAction({ kind: 'close', month })}>
                          <Lock /> Close
                        </Button>
                      </>
                    )}
                    <Button variant="ghost" size="icon" className="size-9" aria-label={`Edit ${monthLabel(month)}`} onClick={() => setAction({ kind: 'edit', month })}>
                      <Pencil />
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Dialog
        open={action?.kind === 'new' || action?.kind === 'edit'}
        onOpenChange={(open) => !open && done()}
        title={target ? `Edit ${monthLabel(target)}` : 'Start a month'}
      >
        <MonthForm month={target} suggested={nextMonth(months, today)} onDone={done} onDelete={target ? () => setAction({ kind: 'delete', month: target }) : undefined} />
      </Dialog>

      <Dialog open={action?.kind === 'manager'} onOpenChange={(open) => !open && done()} title={target ? `Manager for ${monthLabel(target)}` : ''} description="The manager approves entries and records payments.">
        {target ? <ManagerPicker month={target} onDone={done} /> : null}
      </Dialog>

      {target && action?.kind === 'close' ? <CloseMonthDialog month={target} onDone={done} /> : null}

      <ConfirmDialog
        open={action?.kind === 'reopen'}
        onOpenChange={(open) => !open && done()}
        title={target ? `Reopen ${monthLabel(target)}?` : ''}
        description="Its saved balances will be worked out again with the members who are active now, so what people owe may change. Everyone will be told."
        acknowledge="I understand that balances may change"
        confirmLabel="Reopen month"
        submitting={reopen.isPending}
        onConfirm={async () => {
          if (target) await reopen.mutateAsync({ id: target.id, closed: false })
          done()
        }}
      />

      <ConfirmDialog
        open={action?.kind === 'delete'}
        onOpenChange={(open) => !open && done()}
        title={target ? `Delete ${monthLabel(target)}?` : ''}
        description="Its meals, bazar, bills, deposits and rent will no longer appear anywhere. You can't undo this here, and everyone will be told."
        acknowledge="I understand that this can't be undone"
        confirmLabel="Delete month"
        destructive
        submitting={remove.isPending}
        onConfirm={async () => {
          if (target) await remove.mutateAsync(target.id)
          done()
        }}
      />
    </>
  )
}

/** A month's figures are final once it closes, so everything has to be approved or rejected first. */
function CloseMonthDialog({ month, onDone }: { month: Month; onDone: () => void }) {
  const waiting = useWaiting(month.id)
  const close = useSetMonthClosed()
  const navigate = useNavigate()
  const shared = { open: true, onOpenChange: (open: boolean) => !open && onDone() }

  if (waiting.count > 0) {
    return (
      <ConfirmDialog
        {...shared}
        title={`${monthLabel(month)} isn't ready to close`}
        description={`${waiting.count} ${waiting.count === 1 ? 'entry is' : 'entries are'} still waiting. Approve or reject ${waiting.count === 1 ? 'it' : 'them'} first, because the balances are final once the month closes.`}
        confirmLabel="Review now"
        onConfirm={() => void navigate({ to: '/', search: { month: month.id } })}
      />
    )
  }

  return (
    <ConfirmDialog
      {...shared}
      title={`Close ${monthLabel(month)}?`}
      description="This saves everyone's balance as final and locks the month, and tells everyone it's ready. You can reopen it later."
      acknowledge="I understand that these balances become final"
      confirmLabel="Close month"
      submitting={close.isPending || waiting.isPending}
      onConfirm={async () => {
        await close.mutateAsync({ id: month.id, closed: true })
        onDone()
      }}
    />
  )
}

function useManagerOptions() {
  const { data: members = [] } = useMembers()
  return members.filter((m) => m.active && !m.banned).map((m) => ({ value: m.id, label: m.name }))
}

function ManagerPicker({ month, onDone }: { month: Month; onDone: () => void }) {
  const setManager = useSetManager()
  const options = useManagerOptions()
  const [memberId, setMemberId] = useState(month.managerId ?? undefined)
  return (
    <DialogForm
      submitLabel="Save manager"
      submitting={setManager.isPending}
      onSubmit={async (e) => {
        e.preventDefault()
        if (memberId === undefined) return
        if (memberId !== month.managerId) await setManager.mutateAsync({ monthId: month.id, memberId })
        onDone()
      }}
    >
      <Choice label="Manager" hideLabel options={options} value={memberId} onChange={setMemberId} />
    </DialogForm>
  )
}

const monthSchema = z.object({
  year: z.string().refine((v) => /^\d{4}$/.test(v) && Number(v) >= 2000 && Number(v) <= 2100, 'Enter a year such as 2026'),
  monthNo: z.string(),
  managerId: z.number().optional(),
})

function MonthForm({ month, suggested, onDone, onDelete }: { month: Month | null; suggested: { year: number; monthNo: number }; onDone: () => void; onDelete?: () => void }) {
  const create = useCreateMonth()
  const update = useUpdateMonth()
  const navigate = useNavigate()
  const managers = useManagerOptions()
  const initial = month ?? suggested
  const form = useForm<z.infer<typeof monthSchema>>({
    resolver: zodResolver(monthSchema),
    defaultValues: { year: String(initial.year), monthNo: String(initial.monthNo) },
  })
  const items = MONTH_NAMES.map((label, i) => ({ value: String(i + 1), label }))

  return (
    <DialogForm
      submitLabel={month ? 'Save changes' : 'Start month'}
      submitting={create.isPending || update.isPending}
      secondary={
        onDelete ? (
          <Button type="button" variant="destructive" size="lg" onClick={onDelete}>
            <Trash2 /> Delete
          </Button>
        ) : null
      }
      onSubmit={form.handleSubmit(async ({ year, monthNo, managerId }) => {
        const values = { year: Number(year), monthNo: Number(monthNo) }
        if (month) {
          await update.mutateAsync({ id: month.id, ...values })
          return onDone()
        }
        const created = await create.mutateAsync({ ...values, managerId })
        onDone()
        await navigate({ to: '/', search: { month: created.id } })
      })}
    >
      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="mb-1.5 text-sm font-medium">Month</p>
          <Select items={items} value={form.watch('monthNo')} onValueChange={(v) => v && form.setValue('monthNo', v)}>
            <SelectTrigger className="w-full" aria-label="Month name">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Field label="Year" error={form.formState.errors.year?.message}>
          <Input inputMode="numeric" {...form.register('year')} />
        </Field>
      </div>
      {!month && managers.length ? <Choice label="Manager (you can choose later)" options={managers} value={form.watch('managerId')} onChange={(id) => form.setValue('managerId', id)} /> : null}
    </DialogForm>
  )
}
