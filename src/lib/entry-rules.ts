import { daysOf } from './dates.ts'
import { monthLabel } from './format.ts'

// What every bazar, bill and deposit has to meet. The form and the server both check these.

/** The smallest amount that is still above 0 when saved with two decimals. */
export const MIN_AMOUNT = 0.01
export const AMOUNT_TOO_SMALL = 'Enter an amount above 0'

type YearMonth = { year: number; monthNo: number }

export const isInMonth = (month: YearMonth, date: string) => daysOf(month).includes(date)
export const dateOutsideMonth = (month: YearMonth) => `Choose a date in ${monthLabel(month)}`
