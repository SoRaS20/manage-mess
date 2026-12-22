import { createContext, useContext, useState, type ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useDeleteEntry, useMembers, useSaveEntry } from '@/api/hooks'
import type { ExpenseCategory, LedgerEntry, LedgerEntryType, Month, MoneyEntryInput } from '@/api/types'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Choice, DialogForm, Field } from '@/components/form'
import { MemberAmountsForm } from '@/components/member-amounts-form'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { addDays, daysOf, nearestDay, todayISO } from '@/lib/dates'
import { BILL_CATEGORIES, ENTRY_TYPES } from '@/lib/entries'
import { formatTaka, monthLabel } from '@/lib/format'
import { useSelectedMonth } from '@/lib/month'
import { useUser } from '@/lib/session'

type EntryRequest = { type: LedgerEntryType; entry?: LedgerEntry }

const EntrySheetContext = createContext<{ canAdd: boolean; openEntry: (request?: EntryRequest) => void }>({ canAdd: false, openEntry: () => {} })

/** Lets any page open the one form used for all money entries. */
export const useEntrySheet = () => useContext(EntrySheetContext)

export function EntrySheetProvider({ children }: { children: ReactNode }) {
  const { month, canManage } = useSelectedMonth()
  const [request, setRequest] = useState<EntryRequest>({ type: 'bazar' })
  const [open, setOpen] = useState(false)

  const openEntry = (next: EntryRequest = { type: 'bazar' }) => {
    setRequest(next)
    setOpen(true)
  }

  const title = request.entry ? `Edit ${ENTRY_TYPES[request.type].label.toLowerCase()}` : 'Add to the month'

  return (
    <EntrySheetContext.Provider value={{ canAdd: !!month && !month.closed, openEntry }}>
      {children}
      {month ? (
        <Dialog open={open} onOpenChange={setOpen} title={title} description={monthLabel(month)}>
          <EntrySheetContent key={request.entry ? `${request.type}-${request.entry.id}` : 'new'} request={request} month={month} canManage={canManage} onDone={() => setOpen(false)} />
        </Dialog>
      ) : null}
    </EntrySheetContext.Provider>
  )
}

function EntrySheetContent({ request, month, canManage, onDone }: { request: EntryRequest; month: Month; canManage: boolean; onDone: () => void }) {
  const [type, setType] = useState(request.type)
  const types = (Object.keys(ENTRY_TYPES) as LedgerEntryType[]).filter((t) => canManage || !ENTRY_TYPES[t].managerOnly)

  const typePicker = request.entry ? null : (
    <Choice label="What are you adding?" options={types.map((value) => ({ value, label: ENTRY_TYPES[value].label }))} value={type} onChange={setType} />
  )

  if (type === 'rent' || type === 'previous_balance') {
    return <MemberAmountsForm key={type} type={type} month={month} header={typePicker} onDone={onDone} />
  }
  return <EntryForm type={type} entry={request.entry} month={month} canManage={canManage} header={typePicker} onDone={onDone} />
}

const MESS_FUND = 0

const entrySchema = z.object({
  amount: z.string().refine((v) => Number(v) > 0, 'Enter an amount above 0'),
  memberId: z.number({ message: 'Choose a member' }),
  date: z.string().min(1, 'Choose a date'),
  note: z.string().max(255, 'Keep the note under 255 characters'),
  category: z.enum(['gas', 'electricity', 'water', 'internet', 'other']),
  expenseType: z.enum(['regular', 'billable']),
})
type EntryFormValues = z.infer<typeof entrySchema>

function EntryForm({
  type,
  entry,
  month,
  canManage,
  header,
  onDone,
}: {
  type: MoneyEntryInput['type']
  entry?: LedgerEntry
  month: Month
  canManage: boolean
  header: ReactNode
  onDone: () => void
}) {
  const user = useUser()
  const { data: members = [] } = useMembers()
  const save = useSaveEntry(month.id, !canManage)
  const remove = useDeleteEntry(month.id)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const form = useForm<EntryFormValues>({
    resolver: zodResolver(entrySchema),
    defaultValues: {
      amount: entry ? String(entry.amount) : '',
      memberId: entry ? (entry.memberId ?? MESS_FUND) : (user?.memberId ?? undefined),
      date: entry?.entryDate ?? nearestDay(month),
      note: entry?.description ?? '',
      category: (entry?.category as ExpenseCategory | undefined) ?? 'electricity',
      expenseType: entry?.expenseType === 'regular' ? 'regular' : 'billable',
    },
  })
  const { errors } = form.formState
  const values = form.watch()
  const set = <K extends keyof EntryFormValues>(field: K, value: EntryFormValues[K]) =>
    form.setValue(field, value as never, { shouldValidate: form.formState.isSubmitted, shouldDirty: true })

  const isBill = type === 'expense'
  const people = members
    .filter((m) => (m.active && !m.banned) || m.id === entry?.memberId)
    .map((m) => ({ value: m.id, label: m.id === user?.memberId ? `${m.name} (me)` : m.name }))
    .sort((a, b) => Number(b.value === user?.memberId) - Number(a.value === user?.memberId))
  if (isBill) people.push({ value: MESS_FUND, label: 'Mess fund' })

  const days = daysOf(month)
  const today = todayISO()
  const quickDays = [
    { value: today, label: 'Today' },
    { value: addDays(today, -1), label: 'Yesterday' },
  ].filter((d) => days.includes(d.value))

  const onSubmit = form.handleSubmit(async ({ amount, memberId, ...rest }) => {
    // "Mess fund" only makes sense for bills. It can be left over from switching type.
    if (memberId === MESS_FUND && !isBill) return form.setError('memberId', { message: 'Choose a member' })
    await save.mutateAsync({ type, id: entry?.id, amount: Number(amount), memberId: memberId === MESS_FUND ? null : memberId, ...rest })
    onDone()
  })

  return (
    <>
      <DialogForm
        submitLabel={entry ? 'Save changes' : `Add ${ENTRY_TYPES[type].label.toLowerCase()}`}
        submitting={save.isPending}
        onSubmit={onSubmit}
        secondary={
          entry ? (
            <Button type="button" variant="destructive" size="lg" onClick={() => setConfirmDelete(true)}>
              <Trash2 /> Delete
            </Button>
          ) : null
        }
      >
        {header}
        <Field label="Amount (৳)" error={errors.amount?.message}>
          <Input type="number" inputMode="decimal" step="0.01" min={0} placeholder="0" autoFocus={!entry} aria-invalid={!!errors.amount} className="h-14 text-2xl font-semibold tabular-nums md:text-2xl" {...form.register('amount')} />
        </Field>
        {isBill ? (
          <>
            <Choice
              label="Which bill?"
              options={BILL_CATEGORIES}
              value={values.category}
              onChange={(category) => {
                set('category', category)
                set('expenseType', category === 'other' ? 'regular' : 'billable')
              }}
            />
            <Choice
              label="Type"
              fill
              options={[
                { value: 'billable', label: 'Monthly bill' },
                { value: 'regular', label: 'Daily cost' },
              ]}
              value={values.expenseType}
              onChange={(v) => set('expenseType', v)}
            />
          </>
        ) : null}
        <Choice label={ENTRY_TYPES[type].memberLabel} options={people} value={values.memberId} onChange={(v) => set('memberId', v)} error={errors.memberId?.message} />
        <div className="space-y-2">
          {quickDays.length ? <Choice label="When?" options={quickDays} value={values.date} onChange={(v) => set('date', v)} /> : null}
          <Input type="date" aria-label="Date" min={days[0]} max={days[days.length - 1]} aria-invalid={!!errors.date} {...form.register('date')} />
          {errors.date ? <p className="text-sm text-destructive">{errors.date.message}</p> : null}
        </div>
        <Field label="Note (optional)" error={errors.note?.message}>
          <Input placeholder={ENTRY_TYPES[type].notePlaceholder} {...form.register('note')} />
        </Field>
      </DialogForm>

      {entry ? (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title="Delete this entry?"
          description={`${ENTRY_TYPES[type].label} of ${formatTaka(entry.amount)}${entry.memberName ? ` by ${entry.memberName}` : ''} will be removed from the month.`}
          confirmLabel="Delete"
          destructive
          submitting={remove.isPending}
          onConfirm={async () => {
            await remove.mutateAsync({ type, id: entry.id })
            onDone()
          }}
        />
      ) : null}
    </>
  )
}
