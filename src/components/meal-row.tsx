import type { ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { useSetMeal } from '@/api/hooks'
import type { Meal, Member, Month } from '@/api/types'
import { StatusBadge } from '@/components/page'
import { addDays } from '@/lib/dates'
import { formatNumber } from '@/lib/format'
import { mealTotal } from '@/lib/meals'
import { useMealTypes, useMess, useToday } from '@/lib/mess'
import { useSelectedMonth } from '@/lib/month'
import { useUser } from '@/lib/session'
import { cn } from '@/lib/utils'

const stepClass = 'flex size-9 items-center justify-center rounded-lg border bg-card text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-30'

/** One person's meals for one day. Each tap saves. */
export function MealRow({
  month,
  day,
  member,
  meal,
  title,
  children,
}: {
  month: Month
  day: string
  member: Pick<Member, 'id' | 'name'>
  meal: Meal | undefined
  title: ReactNode
  /** Extra controls beside the name, such as approve and reject. */
  children?: ReactNode
}) {
  const user = useUser()
  const { canManage } = useSelectedMonth()
  const { settings } = useMess()
  const today = useToday()
  const mealTypes = useMealTypes(month)
  const setMeal = useSetMeal(month.id, canManage || !settings.approveMeals ? 'approved' : 'pending')

  const isMine = member.id === user?.memberId
  const canEdit = !month.closed && (canManage || (isMine && day >= addDays(today, settings.mealNoticeDays)))
  const counts = meal?.counts ?? {}
  // A meal type that was removed still shows for anyone who had it.
  const shownTypes = mealTypes.filter((type) => !type.archived || counts[type.key] > 0)

  return (
    <li className="border-b px-4 py-3 last:border-0 md:flex md:items-center md:gap-6">
      <div className="flex min-h-10 min-w-0 flex-1 items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium">{title}</span>
            <StatusBadge status={meal?.status} />
          </div>
          <p className="text-sm text-muted-foreground">{meal ? `${formatNumber(mealTotal(counts, mealTypes))} meals` : 'Nothing entered'}</p>
        </div>
        {children}
      </div>
      <div className="mt-2 grid gap-3 md:mt-0 md:w-96 md:justify-end" style={{ gridTemplateColumns: `repeat(${Math.min(shownTypes.length, 3)}, minmax(0, 8rem))` }}>
        {shownTypes.map(({ key, name }) => {
          const count = counts[key] ?? 0
          const change = (next: number) => setMeal.mutate({ member, recordDate: day, counts: { ...counts, [key]: next } })
          return (
            <div key={key} role="group" aria-label={`${name} for ${member.name}`} className="text-center">
              <p className="mb-1 truncate text-xs text-muted-foreground">{name}</p>
              <div className={cn('flex items-center', canEdit ? 'justify-between' : 'justify-center')}>
                {canEdit ? (
                  <button type="button" className={stepClass} aria-label={`Less ${name.toLowerCase()}`} disabled={count <= 0} onClick={() => change(count - 1)}>
                    <Minus className="size-4" />
                  </button>
                ) : null}
                <span aria-live="polite" className={cn('min-w-6 text-lg font-semibold tabular-nums', count === 0 && 'text-muted-foreground')}>
                  {count}
                </span>
                {canEdit ? (
                  <button type="button" className={stepClass} aria-label={`More ${name.toLowerCase()}`} disabled={count >= settings.maxPerMeal} onClick={() => change(count + 1)}>
                    <Plus className="size-4" />
                  </button>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>
    </li>
  )
}
