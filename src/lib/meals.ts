import type { MealCounts, MealSlot } from '@/api/types'

export const MAX_MEAL_COUNT = 3

export const MEAL_SLOTS: Array<{ slot: MealSlot; field: keyof MealCounts; label: string }> = [
  { slot: 'breakfast', field: 'breakfastCount', label: 'Breakfast' },
  { slot: 'lunch', field: 'lunchCount', label: 'Lunch' },
  { slot: 'dinner', field: 'dinnerCount', label: 'Dinner' },
]

export const NO_MEALS: MealCounts = { breakfastCount: 0, lunchCount: 0, dinnerCount: 0 }

/** Breakfast counts as half a meal. The one rule shared by the screens, the server and the reports. */
export function mealTotal(meal: MealCounts): number {
  return meal.breakfastCount * 0.5 + meal.lunchCount + meal.dinnerCount
}
