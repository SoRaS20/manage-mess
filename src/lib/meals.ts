import type { MealType, MessSettings } from './mess-settings'

/** How many of each meal, by meal type key. */
export type MealCounts = Record<string, number>

export const activeOnly = <T extends { archived: boolean }>(items: T[]) => items.filter((item) => !item.archived)

/** The one rule for counting meals, shared by the screens, the server and the reports. */
export function mealTotal(counts: MealCounts, mealTypes: MealType[]): number {
  return mealTypes.reduce((sum, type) => sum + (counts[type.key] ?? 0) * type.weight, 0)
}

/** What "fill the day" enters for someone. */
export const usualMeals = ({ mealTypes }: MessSettings): MealCounts => Object.fromEntries(activeOnly(mealTypes).map((type) => [type.key, type.defaultCount]))

/** "1 lunch, 2 dinner" */
export function describeMeals(counts: MealCounts, mealTypes: MealType[]): string {
  const parts = mealTypes.filter((type) => counts[type.key] > 0).map((type) => `${counts[type.key]} ${type.name.toLowerCase()}`)
  return parts.join(', ') || 'no meals'
}
