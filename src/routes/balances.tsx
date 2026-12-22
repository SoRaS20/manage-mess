import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { useMonthlyReport } from '@/api/hooks'
import type { MemberBalance, Month, MonthlyReport } from '@/api/types'
import { Choice } from '@/components/form'
import { MonthGate } from '@/components/month-gate'
import { NetDue } from '@/components/net-due'
import { Avatar, EmptyState, LoadingRows, PageHeader, Section } from '@/components/page'
import { QueryError } from '@/components/query-state'
import { Statement } from '@/components/statement'
import { formatFullDate } from '@/lib/dates'
import { formatNumber, formatTaka } from '@/lib/format'
import { useUser } from '@/lib/session'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/balances')({
  validateSearch: (search: Record<string, unknown>): { view?: 'table' } => ({ view: search.view === 'table' ? 'table' : undefined }),
  component: () => <MonthGate>{(month) => <BalancesPage key={month.id} month={month} />}</MonthGate>,
})

function BalancesPage({ month }: { month: Month }) {
  const { view } = Route.useSearch()
  const navigate = useNavigate()
  const { data: report, isLoadingError, refetch } = useMonthlyReport(month.id)

  if (isLoadingError) return <><PageHeader title="Balances" /><Section><QueryError what="the balances" onRetry={refetch} /></Section></>
  if (!report) return <><PageHeader title="Balances" /><LoadingRows /></>

  const owed = report.members.reduce((sum, m) => sum + Math.max(m.netDue, 0), 0)
  const owing = report.members.reduce((sum, m) => sum + Math.max(-m.netDue, 0), 0)

  return (
    <>
      <PageHeader title="Balances" description={`Members owe ${formatTaka(owed)}.${owing > 0 ? ` The mess owes back ${formatTaka(owing)}.` : ''}`}>
        <div className="w-44">
          <Choice
            label="View"
            hideLabel
            fill
            options={[{ value: 'list', label: 'List' }, { value: 'table', label: 'Table' }]}
            value={view ?? 'list'}
            onChange={(v) => void navigate({ to: '/balances', search: { view: v === 'table' ? 'table' : undefined }, replace: true })}
          />
        </div>
      </PageHeader>
      {report.savedAt ? (
        <p className="mb-4 text-sm text-muted-foreground">Final balances, saved on {formatFullDate(report.savedAt)}. Changes to members no longer affect them.</p>
      ) : null}
      {report.members.length === 0 ? (
        <Section><EmptyState title="No members this month" /></Section>
      ) : view === 'table' ? (
        <BalanceTable report={report} />
      ) : (
        <BalanceList report={report} />
      )}
      <HowItWorks summary={report.summary} />
    </>
  )
}

function BalanceList({ report }: { report: MonthlyReport }) {
  const memberId = useUser()?.memberId
  const isMe = (m: MemberBalance) => m.memberId === memberId
  // Me first, then whoever owes most.
  const members = [...report.members].sort((a, b) => Number(isMe(b)) - Number(isMe(a)) || b.netDue - a.netDue)

  return (
    <Section>
      {members.map((m) => (
        <details key={m.memberId} open={isMe(m)} className="group border-b last:border-0">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-muted/60 focus-visible:bg-muted focus-visible:outline-none [&::-webkit-details-marker]:hidden">
            <Avatar name={m.memberName} />
            <span className="min-w-0 flex-1 truncate font-medium">{isMe(m) ? `${m.memberName} (me)` : m.memberName}</span>
            <NetDue amount={m.netDue} />
            <ChevronDown className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
          </summary>
          <div className="px-4 pt-1 pb-5 sm:pl-17">
            <Statement balance={m} summary={report.summary} />
          </div>
        </details>
      ))}
    </Section>
  )
}

const COLUMNS: Array<{ field: Exclude<keyof MonthlyReport['totals'], 'netDue' | 'regularShare' | 'billableShare'>; label: string; strong?: boolean }> = [
  { field: 'meals', label: 'Meals' },
  { field: 'mealCost', label: 'Meal cost' },
  { field: 'expenseShare', label: 'Bills' },
  { field: 'rent', label: 'Rent' },
  { field: 'previousBalance', label: 'Previous' },
  { field: 'totalCharges', label: 'Charges', strong: true },
  { field: 'bazarContribution', label: 'Bazar paid' },
  { field: 'expenseContribution', label: 'Bills paid' },
  { field: 'deposit', label: 'Deposits' },
  { field: 'totalPaid', label: 'Paid', strong: true },
]

function BalanceTable({ report }: { report: MonthlyReport }) {
  const cell = (field: (typeof COLUMNS)[number]['field'], value: number) => (field === 'meals' ? formatNumber(value) : formatTaka(value))
  const sticky = 'sticky left-0 bg-card text-left font-medium'

  return (
    <Section className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-right text-sm whitespace-nowrap tabular-nums [&_td]:px-3 [&_td]:py-3 [&_th]:px-3 [&_th]:py-3 [&_tbody>tr>*]:border-b [&_thead>tr>*]:border-b">
        <thead className="text-muted-foreground">
          <tr>
            <th scope="col" className={sticky}>Member</th>
            <th scope="col" className="font-medium">Final</th>
            {COLUMNS.map((c) => <th key={c.field} scope="col" className="font-medium">{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {report.members.map((m) => (
            <tr key={m.memberId}>
              <th scope="row" className={sticky}>{m.memberName}</th>
              <td><NetDue amount={m.netDue} /></td>
              {COLUMNS.map((c) => <td key={c.field} className={cn(c.strong && 'font-semibold')}>{cell(c.field, m[c.field])}</td>)}
            </tr>
          ))}
        </tbody>
        <tfoot className="font-semibold">
          <tr>
            <th scope="row" className={sticky}>Total</th>
            <td>{formatTaka(report.totals.netDue)}</td>
            {COLUMNS.map((c) => <td key={c.field}>{cell(c.field, report.totals[c.field])}</td>)}
          </tr>
        </tfoot>
      </table>
    </Section>
  )
}

function HowItWorks({ summary }: { summary: MonthlyReport['summary'] }) {
  return (
    <details className="text-sm text-muted-foreground">
      <summary className="inline-flex min-h-10 cursor-pointer items-center font-medium text-foreground">How is this worked out?</summary>
      <ul className="mt-1 max-w-prose list-disc space-y-1.5 pl-5">
        <li>
          One meal costs {formatTaka(summary.mealRate)}: {formatTaka(summary.totalBazar)} of bazar over {formatNumber(summary.totalMeals)} meals. Breakfast counts as half.
        </li>
        <li>
          Bills of {formatTaka(summary.totalExpenses)} are shared by {summary.sharingCount} people, {formatTaka(summary.expenseSharePerMember)} each.
        </li>
        <li>Everyone gets credit for bazar and bills they paid, and for their deposits.</li>
        <li>Only approved entries count.</li>
      </ul>
    </details>
  )
}
