import type { Month } from '@/api/types'
import { todayIn } from './dates'
import { formatMoney } from './format'
import { completeSettings, type MealType } from './mess-settings'
import { useUser } from './session'

// Shown for a moment while signing out, when there is no mess.
const NO_MESS = { id: 0, name: 'Mess Manager', type: 'other' as const, settings: completeSettings({}) }

/** The signed-in user's mess and its settings. */
export const useMess = () => useUser()?.mess ?? NO_MESS

/** Formats amounts in the mess's currency. */
export function useMoney(): (amount: number) => string {
  const { currency } = useMess().settings
  return (amount) => formatMoney(amount, currency)
}

/** Today where the mess is, which the server checks against too. */
export const useToday = () => todayIn(useMess().settings.timeZone)

/** Closed months keep the meal types they closed with. */
export function useMealTypes(month: Pick<Month, 'mealTypes'>): MealType[] {
  const { mealTypes } = useMess().settings
  return month.mealTypes ?? mealTypes
}
