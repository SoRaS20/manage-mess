import { useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useApproveAllMeals, useLedger, useMeals, useMembers, useMonthlyReport } from '@/api/hooks'
import type { Month, MonthlyReport } from '@/api/types'
import { MealRow } from '@/components/meal-row'
import { MonthGate } from '@/components/month-gate'
import { MoneyRow, ReviewButtons } from '@/components/money-list'
import { LoadingRows, PageHeader, Section } from '@/components/page'
import { QueryError } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { addDays, daysOf, formatDay, formatRelativeDay, todayISO } from '@/lib/dates'
import { formatNumber, formatTaka } from '@/lib/format'
import { MEAL_SLOTS } from '@/lib/meals'
import { useSelectedMonth } from '@/lib/month'
import { useUser } from '@/lib/session'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/')({
  component: () => <MonthGate>{(month) => <HomePage key={month.id} month={month} />}</MonthGate>,
})

function HomePage({ month }: { month: Month }) {
  const { canManage } = useSelectedMonth()
  const user = useUser()
  const { data: members } = useMembers()
  const me = members?.find((m) => m.id === user?.memberId)

  const manager = !month.manager ? <NoManager /> : month.managerId === me?.id ? "You're this month's manager" : `${month.manager.name} is this month's manager`

  return (
    <>
      <PageHeader title={`Hello, ${me?.name ?? user?.username}`} description={manager} />
      <BalanceHero month={month} />
      {canManage && !month.closed ? <Waiting month={month} /> : null}
      <MyMeals month={month} />
      <RecentMoney month={month} />
    </>
  )
}

function NoManager() {
  const isAdmin = useUser()?.role === 'ADMIN'
  return isAdmin ? (
    <Link to="/months" className="font-medium text-primary underline underline-offset-2">
      Choose a manager for this month
    </Link>
  ) : (
    'No manager chosen yet'
  )
}

/** The answer most people open the app for: what do I owe? */
function BalanceHero({ month }: { month: Month }) {
  const memberId = useUser()?.memberId
  const { data: report, isLoadingError, refetch } = useMonthlyReport(month.id)

  if (isLoadingError) return <Section><QueryError what="your balance" onRetry={refetch} /></Section>
  if (!report) return <div className="mb-6"><LoadingRows rows={2} /></div>

  const mine = report.members.find((m) => m.memberId === memberId)
  // Someone without a member profile sees the mess as a whole.
  const amount = mine ? mine.netDue : report.totals.netDue
  const label = mine
    ? amount > 0 ? 'You owe' : amount < 0 ? 'You get back' : 'You are settled'
    : amount >= 0 ? 'Still to collect from members' : 'The mess owes members'

  return (
    <Section>
      <Link to="/balances" className="flex items-center gap-4 px-5 py-5 hover:bg-muted/60">
        <div className="min-w-0 flex-1">
          <p className="text-muted-foreground">{label}</p>
          <p className={cn('text-4xl font-bold tracking-tight tabular-nums', mine && amount > 0 && 'text-destructive', mine && amount < 0 && 'text-success')}>
            {formatTaka(Math.abs(amount))}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatTaka(mine?.totalCharges ?? report.totals.totalCharges)} charged, {formatTaka(mine?.totalPaid ?? report.totals.totalPaid)} paid so far
          </p>
        </div>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
      </Link>
      <MonthFigures summary={report.summary} />
    </Section>
  )
}

function MonthFigures({ summary }: { summary: MonthlyReport['summary'] }) {
  const figures = [
    ['Meal rate', formatTaka(summary.mealRate)],
    ['Meals', formatNumber(summary.totalMeals)],
    ['Bazar', formatTaka(summary.totalBazar)],
    ['Bills', formatTaka(summary.totalExpenses)],
  ]
  return (
    <dl className="grid grid-cols-2 gap-px border-t bg-border sm:grid-cols-4">
      {figures.map(([label, value]) => (
        <div key={label} className="bg-card px-5 py-3">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function MyMeals({ month }: { month: Month }) {
  const memberId = useUser()?.memberId
  const { data: members } = useMembers()
  const { data: meals } = useMeals(month.id)

  const me = members?.find((m) => m.id === memberId)
  const today = todayISO()
  const days = [today, addDays(today, 1)].filter((day) => daysOf(month).includes(day))
  if (!me || !me.active || !meals || !days.length || month.closed) return null

  return (
    <Section title="My meals">
      <ul>
        {days.map((day) => (
          <MealRow key={day} month={month} day={day} member={me} meal={meals.find((m) => m.memberId === me.id && m.recordDate === day)} title={formatRelativeDay(day)} />
        ))}
      </ul>
    </Section>
  )
}

const WAITING_PREVIEW = 5

/** Everything the manager has to decide, in one place. */
function Waiting({ month }: { month: Month }) {
  const meals = useMeals(month.id)
  const ledger = useLedger(month.id)
  const approveAll = useApproveAllMeals(month.id)
  const [showAll, setShowAll] = useState(false)

  const waitingMeals = (meals.data ?? []).filter((m) => m.status === 'pending').sort((a, b) => a.recordDate.localeCompare(b.recordDate))
  const waitingMoney = (ledger.data ?? []).filter((e) => e.status === 'pending')
  const total = waitingMeals.length + waitingMoney.length

  if (meals.isLoadingError || ledger.isLoadingError) {
    return <Section title="Waiting for you"><QueryError what="what's waiting" onRetry={() => Promise.all([meals.refetch(), ledger.refetch()])} /></Section>
  }
  if (!total) return null

  const shownMoney = showAll ? waitingMoney : waitingMoney.slice(0, WAITING_PREVIEW)
  const shownMeals = showAll ? waitingMeals : waitingMeals.slice(0, WAITING_PREVIEW - shownMoney.length)
  const hidden = total - shownMoney.length - shownMeals.length

  return (
    <Section
      title={`Waiting for you (${total})`}
      action={
        waitingMeals.length > 1 ? (
          <Button variant="outline" size="sm" onClick={() => approveAll.mutate()} disabled={approveAll.isPending}>
            Approve all {waitingMeals.length} meals
          </Button>
        ) : null
      }
    >
      <ul>
        {shownMoney.map((entry) => (
          <MoneyRow key={`${entry.type}-${entry.id}`} entry={entry} />
        ))}
        {shownMeals.map((meal) => (
          <li key={meal.id} className="flex items-center gap-3 border-b px-4 py-3 last:border-0">
            <Link to="/meals" search={{ day: meal.recordDate }} className="min-w-0 flex-1">
              <span className="block truncate font-medium">{meal.memberName}'s meals</span>
              <span className="text-sm text-muted-foreground">
                {formatDay(meal.recordDate)}: {MEAL_SLOTS.filter((s) => meal[s.field] > 0).map((s) => `${meal[s.field]} ${s.label.toLowerCase()}`).join(', ') || 'no meals'}
              </span>
            </Link>
            <ReviewButtons monthId={month.id} type="meal" id={meal.id} label={`${meal.memberName}'s meals`} />
          </li>
        ))}
      </ul>
      {hidden > 0 ? (
        <Button variant="ghost" className="w-full rounded-none border-t" onClick={() => setShowAll(true)}>
          Show {hidden} more
        </Button>
      ) : null}
    </Section>
  )
}

function RecentMoney({ month }: { month: Month }) {
  const { canManage } = useSelectedMonth()
  const { data, isLoadingError, refetch } = useLedger(month.id)
  if (isLoadingError) return <Section title="Recent money"><QueryError what="recent entries" onRetry={refetch} /></Section>

  // The server sorts by when things were added. A manager already sees waiting ones above.
  const recent = (data ?? []).filter((e) => !(canManage && !month.closed && e.status === 'pending')).slice(0, 5)
  if (!recent.length) return null

  return (
    <Section title="Recent money" action={<Link to="/money" className="text-sm font-medium text-primary">See all</Link>}>
      <ul>
        {recent.map((entry) => (
          <MoneyRow key={`${entry.type}-${entry.id}`} entry={entry} />
        ))}
      </ul>
    </Section>
  )
}
