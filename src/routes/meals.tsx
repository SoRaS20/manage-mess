import { useEffect, useRef } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Copy, Utensils } from 'lucide-react'
import { useFillDay, useMeals, useMembers } from '@/api/hooks'
import type { Meal, Member, Month } from '@/api/types'
import { Choice } from '@/components/form'
import { MealRow } from '@/components/meal-row'
import { ReviewButtons } from '@/components/money-list'
import { MonthGate } from '@/components/month-gate'
import { EmptyState, LoadingRows, PageHeader, Section } from '@/components/page'
import { QueryError } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { addDays, daysOf, formatDay, formatRelativeDay, nearestDay, parseISO } from '@/lib/dates'
import { formatNumber } from '@/lib/format'
import { mealTotal, usualMeals } from '@/lib/meals'
import { useMealTypes, useMess, useToday } from '@/lib/mess'
import { useSelectedMonth } from '@/lib/month'
import { useUser } from '@/lib/session'
import { cn } from '@/lib/utils'

type MealsSearch = { day?: string; view?: 'month' }

export const Route = createFileRoute('/meals')({
  validateSearch: (search: Record<string, unknown>): MealsSearch => ({
    day: typeof search.day === 'string' ? search.day : undefined,
    view: search.view === 'month' ? 'month' : undefined,
  }),
  component: () => <MonthGate>{(month) => <MealsPage key={month.id} month={month} />}</MonthGate>,
})

function MealsPage({ month }: { month: Month }) {
  const { day: requestedDay, view } = Route.useSearch()
  const navigate = useNavigate()
  const user = useUser()
  const meals = useMeals(month.id)
  const members = useMembers()
  const today = useToday()

  const day = requestedDay && daysOf(month).includes(requestedDay) ? requestedDay : nearestDay(month, today)

  const header = (
    <PageHeader title="Meals">
      <div className="w-44">
        <Choice
          label="View"
          hideLabel
          fill
          options={[{ value: 'day', label: 'Day' }, { value: 'month', label: 'Month' }]}
          value={view ?? 'day'}
          onChange={(v) => void navigate({ to: '/meals', search: { day, view: v === 'month' ? 'month' : undefined } })}
        />
      </div>
    </PageHeader>
  )

  if (meals.isLoadingError || members.isLoadingError) {
    return <>{header}<Section><QueryError what="the meals" onRetry={() => Promise.all([meals.refetch(), members.refetch()])} /></Section></>
  }
  if (!meals.data || !members.data) return <>{header}<LoadingRows /></>

  // Me first, then current members, then anyone who left but has meals this month.
  const hasMeals = new Set(meals.data.map((m) => m.memberId))
  const people = members.data
    .filter((m) => (m.active && !m.banned) || hasMeals.has(m.id))
    .sort((a, b) => Number(b.id === user?.memberId) - Number(a.id === user?.memberId) || Number(b.active) - Number(a.active) || a.name.localeCompare(b.name))

  return (
    <>
      {header}
      {people.length === 0 ? (
        <Section>
          <EmptyState title="No members yet">
            <Link to="/members" className="font-medium text-primary underline underline-offset-2">Add members</Link> to start counting meals.
          </EmptyState>
        </Section>
      ) : view === 'month' ? (
        <MonthTable month={month} meals={meals.data} people={people} />
      ) : (
        <DayView month={month} day={day} meals={meals.data} people={people} />
      )}
    </>
  )
}

function DayView({ month, day, meals, people }: { month: Month; day: string; meals: Meal[]; people: Member[] }) {
  const { canManage } = useSelectedMonth()
  const user = useUser()
  const mealTypes = useMealTypes(month)
  const today = useToday()
  const canEdit = canManage && !month.closed
  const dayMeals = new Map(meals.filter((m) => m.recordDate === day).map((m) => [m.memberId, m]))
  const shown = people.filter((m) => (m.active && !m.banned) || dayMeals.has(m.id))
  const missing = shown.filter((m) => !dayMeals.has(m.id)).length
  const total = [...dayMeals.values()].filter((m) => m.status === 'approved').reduce((sum, m) => sum + mealTotal(m.counts, mealTypes), 0)

  return (
    <>
      <DayStrip month={month} day={day} meals={meals} />
      <Section title={formatRelativeDay(day, today)} action={<span className="text-sm text-muted-foreground tabular-nums">{formatNumber(total)} meals approved</span>}>
        {canEdit && missing > 0 ? <FillDay month={month} day={day} missing={missing} hasPrevious={meals.some((m) => m.recordDate === addDays(day, -1))} /> : null}
        <ul>
          {shown.map((member) => {
            const meal = dayMeals.get(member.id)
            return (
              <MealRow key={member.id} month={month} day={day} member={member} meal={meal} title={member.id === user?.memberId ? `${member.name} (me)` : member.name}>
                {canEdit && meal?.id && meal.status === 'pending' ? <ReviewButtons monthId={month.id} type="meal" id={meal.id} label={`${member.name}'s meals`} /> : null}
              </MealRow>
            )
          })}
        </ul>
      </Section>
    </>
  )
}

/** Fills only the people with nothing entered, so it never overwrites anyone's choice. */
function FillDay({ month, day, missing, hasPrevious }: { month: Month; day: string; missing: number; hasPrevious: boolean }) {
  const fill = useFillDay(month.id)
  const { settings } = useMess()
  const previousDay = addDays(day, -1)
  const usual = usualMeals(settings)
  const usualLabel = settings.mealTypes
    .filter((type) => usual[type.key] > 0)
    .map((type) => (usual[type.key] > 1 ? `${usual[type.key]} × ${type.name}` : type.name))
    .join(' + ')
  if (!usualLabel && !hasPrevious) return null

  return (
    <div className="flex flex-wrap items-center gap-2 border-b bg-accent/50 px-4 py-3">
      <p className="w-full text-sm sm:w-auto sm:flex-1">
        {missing} {missing === 1 ? 'person has' : 'people have'} nothing entered. Fill them in with:
      </p>
      {usualLabel ? (
        <Button size="sm" onClick={() => fill.mutate({ recordDate: day })} disabled={fill.isPending}>
          <Utensils /> {usualLabel}
        </Button>
      ) : null}
      {hasPrevious ? (
        <Button size="sm" variant="outline" onClick={() => fill.mutate({ recordDate: day, copyFrom: previousDay })} disabled={fill.isPending}>
          <Copy /> Same as {formatDay(previousDay)}
        </Button>
      ) : null}
    </div>
  )
}

function DayStrip({ month, day, meals }: { month: Month; day: string; meals: Meal[] }) {
  const today = useToday()
  const selected = useRef<HTMLAnchorElement>(null)
  const waiting = new Set(meals.filter((m) => m.status === 'pending').map((m) => m.recordDate))

  useEffect(() => {
    selected.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [day])

  return (
    <nav aria-label="Days" className="-mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:mx-0 md:px-1">
      {daysOf(month).map((d) => {
        const isSelected = d === day
        const date = parseISO(d)
        return (
          <Link
            key={d}
            ref={isSelected ? selected : undefined}
            to="/meals"
            search={{ day: d }}
            replace
            aria-label={`${formatRelativeDay(d, today)}${waiting.has(d) ? ', has meals waiting' : ''}`}
            aria-current={isSelected ? 'date' : undefined}
            className={cn(
              'relative flex h-16 w-12 shrink-0 flex-col items-center justify-center rounded-xl border bg-card',
              isSelected ? 'border-primary bg-primary text-primary-foreground' : d === today ? 'border-primary' : 'hover:bg-muted',
            )}
          >
            <span className={cn('text-xs', !isSelected && 'text-muted-foreground')}>{date.toLocaleDateString('en-US', { weekday: 'short' })}</span>
            <span className="text-lg font-semibold tabular-nums">{date.getDate()}</span>
            {waiting.has(d) ? <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-warning" /> : null}
          </Link>
        )
      })}
    </nav>
  )
}

/** The whole month at a glance. Tap a day to change it. */
function MonthTable({ month, meals, people }: { month: Month; meals: Meal[]; people: Member[] }) {
  const user = useUser()
  const today = useToday()
  const byKey = new Map(meals.map((m) => [`${m.memberId}:${m.recordDate}`, m]))
  const mealTypes = useMealTypes(month)
  const approvedTotal = (rows: Meal[]) => rows.filter((m) => m.status === 'approved').reduce((sum, m) => sum + mealTotal(m.counts, mealTypes), 0)
  const stickyCell = 'sticky left-0 z-10 bg-card text-left'

  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground">Tap a day to change it. Totals count approved meals; amber ones are still waiting.</p>
      <Section className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-center text-sm tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={cn(stickyCell, 'border-b px-4 py-3 font-semibold')}>Day</th>
              {people.map((m) => (
                <th key={m.id} scope="col" title={m.name} className={cn('max-w-24 min-w-16 truncate border-b px-2 py-3 font-semibold', m.id === user?.memberId && 'text-primary')}>
                  {m.name}
                </th>
              ))}
              <th scope="col" className="border-b px-3 py-3 font-semibold">All</th>
            </tr>
          </thead>
          <tbody>
            {daysOf(month).map((d) => (
              <tr key={d}>
                <th scope="row" className={cn(stickyCell, 'border-b font-medium')}>
                  <Link to="/meals" search={{ day: d }} className={cn('block px-4 py-2.5 whitespace-nowrap hover:underline', d === today && 'font-bold text-primary')}>
                    {formatDay(d)}
                  </Link>
                </th>
                {people.map((m) => {
                  const meal = byKey.get(`${m.id}:${d}`)
                  return (
                    <td key={m.id} className={cn('border-b px-2', meal?.status === 'pending' && 'bg-warning/15 text-warning', meal?.status === 'rejected' && 'text-muted-foreground line-through', !meal && 'text-muted-foreground')}>
                      {meal ? formatNumber(mealTotal(meal.counts, mealTypes)) : '–'}
                    </td>
                  )
                })}
                <td className="border-b px-3 font-medium">{formatNumber(approvedTotal(meals.filter((m) => m.recordDate === d)))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-bold">
              <th scope="row" className={cn(stickyCell, 'px-4 py-3')}>Total</th>
              {people.map((m) => (
                <td key={m.id} className="px-2 py-3">{formatNumber(approvedTotal(meals.filter((x) => x.memberId === m.id)))}</td>
              ))}
              <td className="px-3 py-3">{formatNumber(approvedTotal(meals))}</td>
            </tr>
          </tfoot>
        </table>
      </Section>
    </>
  )
}
