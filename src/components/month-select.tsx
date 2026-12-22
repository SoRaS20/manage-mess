import type { Month } from '@/api/types'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { monthLabel } from '@/lib/format'
import { sortMonths, useSelectMonth } from '@/lib/month'

/** Switches the month for the whole app. */
export function MonthSelect({ months, value, className }: { months: Month[]; value: number; className?: string }) {
  const selectMonth = useSelectMonth()
  const items = sortMonths(months).map((m) => ({ value: m.id, label: `${monthLabel(m)}${m.closed ? ' (closed)' : ''}` }))
  return (
    <Select items={items} value={value} onValueChange={(id) => id !== null && void selectMonth(id)}>
      <SelectTrigger className={className} aria-label="Month">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value} className="min-h-10">
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
