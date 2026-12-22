import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Plus, Scale } from 'lucide-react'
import { useLedger } from '@/api/hooks'
import type { LedgerEntry, LedgerEntryType, Month } from '@/api/types'
import { useEntrySheet } from '@/components/entry-sheet'
import { Choice } from '@/components/form'
import { MoneyRow } from '@/components/money-list'
import { MonthGate } from '@/components/month-gate'
import { EmptyState, LoadingRows, PageHeader, Section } from '@/components/page'
import { QueryError } from '@/components/query-state'
import { Button, buttonVariants } from '@/components/ui/button'
import { formatRelativeDay } from '@/lib/dates'
import { ENTRY_TYPES } from '@/lib/entries'
import { useMoney, useToday } from '@/lib/mess'
import { cn } from '@/lib/utils'

type Filter = 'all' | 'waiting' | LedgerEntryType

const FILTER_LABELS: Record<Filter, string> = {
  all: 'All',
  waiting: 'Waiting',
  bazar: 'Bazar',
  expense: 'Bills',
  deposit: 'Deposits',
  rent: 'Rent',
  previous_balance: 'Previous dues',
}

export const Route = createFileRoute('/money')({
  validateSearch: (search: Record<string, unknown>): { show?: Filter } => ({
    show: typeof search.show === 'string' && search.show in FILTER_LABELS ? (search.show as Filter) : undefined,
  }),
  component: () => <MonthGate>{(month) => <MoneyPage key={month.id} month={month} />}</MonthGate>,
})

const matches = (filter: Filter) => (e: LedgerEntry) => filter === 'all' || (filter === 'waiting' ? e.status === 'pending' : e.type === filter)

const MONTHLY = 'For the whole month'

/** Newest day first. Rent and previous dues have no date, so they come last. */
function groupByDay(entries: LedgerEntry[], today: string): Array<[string, LedgerEntry[]]> {
  const groups = new Map<string, LedgerEntry[]>()
  for (const entry of entries) {
    const key = entry.entryDate ?? ''
    groups.set(key, [...(groups.get(key) ?? []), entry])
  }
  return [...groups].sort(([a], [b]) => b.localeCompare(a)).map(([day, rows]) => [day ? formatRelativeDay(day, today) : MONTHLY, rows])
}

function MoneyPage({ month }: { month: Month }) {
  const { show = 'all' } = Route.useSearch()
  const navigate = useNavigate()
  const { canAdd, addable, openEntry } = useEntrySheet()
  const money = useMoney()
  const today = useToday()
  const { data, isLoadingError, refetch } = useLedger(month.id)

  if (isLoadingError) return <><PageHeader title="Money" /><Section><QueryError what="the money entries" onRetry={refetch} /></Section></>
  if (!data) return <><PageHeader title="Money" /><LoadingRows /></>

  // Always offer the filter in use, even after its last entry is gone.
  const filters = (Object.keys(FILTER_LABELS) as Filter[]).filter((f) => f === show || data.some(matches(f)) || f === 'all')
  const entries = data.filter(matches(show))
  const total = entries.filter((e) => show === 'waiting' || e.status === 'approved').reduce((sum, e) => sum + e.amount, 0)
  const addType = show in ENTRY_TYPES ? (show as LedgerEntryType) : addable[0]
  const canAddType = canAdd && show !== 'waiting' && addable.includes(addType)

  return (
    <>
      <PageHeader title="Money" description={show === 'all' ? `${entries.length} entries this month` : `${FILTER_LABELS[show]}: ${money(total)}`}>
        {/* The menu has this on larger screens. */}
        <Link to="/balances" className={cn(buttonVariants({ variant: 'outline' }), 'md:hidden')}>
          <Scale /> Balances
        </Link>
      </PageHeader>
      <div className="mb-5">
        <Choice
          label="Show"
          hideLabel
          options={filters.map((value) => ({ value, label: value === 'waiting' ? `Waiting (${data.filter(matches('waiting')).length})` : FILTER_LABELS[value] }))}
          value={show}
          onChange={(v) => void navigate({ to: '/money', search: { show: v === 'all' ? undefined : v }, replace: true })}
        />
      </div>
      {entries.length === 0 ? (
        <Section>
          <EmptyState title={show === 'waiting' ? 'Nothing is waiting' : 'Nothing here yet'}>
            {canAddType ? (
              <Button onClick={() => openEntry({ type: addType })}>
                <Plus /> Add {ENTRY_TYPES[addType].label.toLowerCase()}
              </Button>
            ) : null}
          </EmptyState>
        </Section>
      ) : (
        groupByDay(entries, today).map(([day, rows]) => (
          <Section key={day} title={day}>
            <ul>
              {rows.map((entry) => (
                <MoneyRow key={`${entry.type}-${entry.id}`} entry={entry} />
              ))}
            </ul>
          </Section>
        ))
      )}
    </>
  )
}
