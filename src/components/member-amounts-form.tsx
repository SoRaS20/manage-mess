import { useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Copy, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { ledgerQuery, reportQuery, useLedger, useMembers, useSetMemberAmounts } from '@/api/hooks'
import type { Month } from '@/api/types'
import { DialogForm } from '@/components/form'
import { LoadingRows } from '@/components/page'
import { QueryError } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { DialogBody } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { MONTH_NAMES } from '@/lib/format'
import { sortMonths, useSelectedMonth } from '@/lib/month'

const isBefore = (a: Month, b: Month) => a.year < b.year || (a.year === b.year && a.monthNo < b.monthNo)

/** Sets everyone's rent, or carried-over balance, on one screen. Blank means none. */
export function MemberAmountsForm({ type, month, header, onDone }: { type: 'rent' | 'previous_balance'; month: Month; header: ReactNode; onDone: () => void }) {
  const isRent = type === 'rent'
  const queryClient = useQueryClient()
  const { months = [] } = useSelectedMonth()
  const membersQuery = useMembers()
  const ledger = useLedger(month.id)
  const save = useSetMemberAmounts(month.id, type)
  // Only what was typed. Everything else shows the saved amount.
  const [typed, setTyped] = useState<Record<number, string>>({})
  const [copying, setCopying] = useState(false)

  if (membersQuery.isLoadingError || ledger.isLoadingError) {
    return <DialogBody>{header}<QueryError what="the current amounts" onRetry={() => Promise.all([membersQuery.refetch(), ledger.refetch()])} /></DialogBody>
  }
  if (!membersQuery.data || !ledger.data) return <DialogBody>{header}<LoadingRows rows={3} /></DialogBody>

  const saved = new Map(ledger.data.filter((e) => e.type === type).map((e) => [e.memberId, e.amount]))
  const people = membersQuery.data.filter((m) => (m.active && !m.banned) || saved.has(m.id))
  const lastMonth = sortMonths(months.filter((m) => isBefore(m, month)))[0]
  const valueOf = (memberId: number) => typed[memberId] ?? String(saved.get(memberId) ?? '')

  const copyLastMonth = async () => {
    setCopying(true)
    try {
      const amounts = isRent
        ? (await queryClient.fetchQuery(ledgerQuery(lastMonth.id))).filter((e) => e.type === 'rent').map((e) => [e.memberId, e.amount] as const)
        : ((await queryClient.fetchQuery(reportQuery(lastMonth.id)))?.members ?? []).map((m) => [m.memberId, m.netDue] as const)
      const byMember = new Map(amounts)
      setTyped(Object.fromEntries(people.filter((m) => byMember.has(m.id)).map((m) => [m.id, String(byMember.get(m.id) || '')])))
    } catch {
      toast.error(`Couldn't load ${MONTH_NAMES[lastMonth.monthNo - 1]}. Try again.`)
    } finally {
      setCopying(false)
    }
  }

  const submit = async () => {
    const entries = people
      .map((m) => ({ memberId: m.id, amount: Number(valueOf(m.id)) || null }))
      .filter((e) => e.amount !== (saved.get(e.memberId) || null))
    if (entries.length) await save.mutateAsync(entries)
    onDone()
  }

  return (
    <DialogForm
      submitLabel={isRent ? 'Save rent' : 'Save previous dues'}
      submitting={save.isPending}
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      {header}
      <p className="text-sm text-muted-foreground">
        {isRent ? "Each person's rent for this month." : 'What each person still owed from before. Use a minus if the mess owes them.'}
      </p>
      {lastMonth ? (
        <Button type="button" variant="outline" className="w-full" onClick={() => void copyLastMonth()} disabled={copying}>
          {copying ? <Loader2 className="animate-spin" /> : <Copy />}
          {isRent ? `Copy rent from ${MONTH_NAMES[lastMonth.monthNo - 1]}` : `Use final balances from ${MONTH_NAMES[lastMonth.monthNo - 1]}`}
        </Button>
      ) : null}
      <div className="space-y-2">
        {people.map((m) => (
          <label key={m.id} className="flex items-center gap-3">
            <span className="min-w-0 flex-1 truncate font-medium">{m.name}</span>
            <Input
              type="number"
              step="0.01"
              // Phone keypads for decimals have no minus key, and dues can be negative.
              inputMode={isRent ? 'decimal' : undefined}
              min={isRent ? 0 : undefined}
              placeholder="0"
              value={valueOf(m.id)}
              onChange={(e) => setTyped((t) => ({ ...t, [m.id]: e.target.value }))}
              className="w-32 text-right tabular-nums"
            />
          </label>
        ))}
      </div>
    </DialogForm>
  )
}
