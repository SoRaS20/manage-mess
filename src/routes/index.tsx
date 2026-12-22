import { useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useApproveAllMeals, useLedger, useMeals, useMembers, useMonthlyReport, useWaiting } from '@/api/hooks'
import type { Month, MonthlyReport } from '@/api/types'
import { MealRow } from '@/components/meal-row'
import { MonthGate } from '@/components/month-gate'
import { MoneyRow, ReviewButtons } from '@/components/money-list'
import { LoadingRows, PageHeader, Section } from '@/components/page'
import { QueryError } from '@/components/query-state'
import { Button, buttonVariants } from '@/components/ui/button'
import { addDays, daysOf, formatDay, formatRelativeDay } from '@/lib/dates'
import { formatNumber } from '@/lib/format'
import { describeMeals } from '@/lib/meals'
import { useMealTypes, useMoney, useToday } from '@/lib/mess'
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
  const isAdmin = user?.role === 'ADMIN'
  const manager = !month.manager ? <NoManager /> : month.managerId === me?.id ? "You're this month's manager" : `${month.manager.name} is this month's manager`

  return (
    <>
      <PageHeader title={`Hello, ${me?.name ?? user?.username}`} description={manager} />
      {isAdmin && members?.length === 1 ? <AddMembersPrompt /> : null}
      <BalanceHero month={month} />
      {canManage && !month.closed ? <Waiting month={month} /> : null}
      <MyMeals month={month} />
      <RecentMoney month={month} />
    </>
  )
}

/** The one thing left to do after setting up a mess. */
function AddMembersPrompt() {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl bg-accent px-5 py-4 text-accent-foreground">
      <p className="min-w-48 flex-1 font-medium">Your mess is ready. Next, add the people in it.</p>
      <Link to="/members" className={buttonVariants()}>
        Add members
      </Link>
    </div>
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
  const money = useMoney()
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
            {money(Math.abs(amount))}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {money(mine?.totalCharges ?? report.totals.totalCharges)} charged, {money(mine?.totalPaid ?? report.totals.totalPaid)} paid so far
          </p>
        </div>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
      </Link>
      <MonthFigures summary={report.summary} />
    </Section>
  )
}

function MonthFigures({ summary }: { summary: MonthlyReport['summary'] }) {
  const money = useMoney()
  const figures = [
    ['Meal rate', money(summary.mealRate)],
    ['Meals', formatNumber(summary.totalMeals)],
    ['Bazar', money(summary.totalBazar)],
    ['Bills', money(summary.totalExpenses)],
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
  const today = useToday()
  const days = [today, addDays(today, 1)].filter((day) => daysOf(month).includes(day))
  if (!me || !me.active || !meals || !days.length || month.closed) return null

  return (
    <Section title="My meals">
      <ul>
        {days.map((day) => (
          <MealRow key={day} month={month} day={day} member={me} meal={meals.find((m) => m.memberId === me.id && m.recordDate === day)} title={formatRelativeDay(day, today)} />
        ))}
      </ul>
    </Section>
  )
}

const WAITING_PREVIEW = 5

/** Everything the manager has to decide, in one place. */
function Waiting({ month }: { month: Month }) {
  const mealTypes = useMealTypes(month)
  const { meals: waitingMeals, money: waitingMoney, count: total, isLoadingError, refetch } = useWaiting(month.id)
  const approveAll = useApproveAllMeals(month.id)
  const [showAll, setShowAll] = useState(false)

  if (isLoadingError) return <Section title="Waiting for you"><QueryError what="what's waiting" onRetry={refetch} /></Section>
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
                {formatDay(meal.recordDate)}: {describeMeals(meal.counts, mealTypes)}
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
