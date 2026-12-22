import { useNavigate, useSearch } from '@tanstack/react-router'
import { useMonths } from '@/api/hooks'
import type { Month } from '@/api/types'
import { monthOf } from './dates'
import { useToday } from './mess'
import { useCanManage } from './session'

/** Newest first. */
export const sortMonths = <T extends { year: number; monthNo: number }>(months: T[]): T[] =>
  [...months].sort((a, b) => b.year - a.year || b.monthNo - a.monthNo)

function defaultMonth(months: Month[], today: string): Month | undefined {
  const { year, monthNo } = monthOf(today)
  return months.find((m) => m.year === year && m.monthNo === monthNo) ?? sortMonths(months)[0]
}

/**
 * The month every page shows. It lives in the URL as ?month=, so it survives
 * moving between pages, reloading and sharing a link.
 */
export function useSelectedMonth() {
  const selectedId = useSearch({ strict: false }).month
  const query = useMonths()
  const today = useToday()
  const month = query.data && (query.data.find((m) => m.id === selectedId) ?? defaultMonth(query.data, today))
  const canManage = useCanManage(month?.managerId ?? null)
  return { ...query, months: query.data, month, canManage }
}

export function useSelectMonth() {
  const navigate = useNavigate()
  // The chosen day belongs to the old month, so it is dropped.
  return (id: number) => navigate({ to: '.', search: (prev) => ({ ...prev, month: id, day: undefined }) })
}
