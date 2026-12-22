import { z } from 'zod'

/**
 * Everything a mess can decide for itself. It is stored with the mess and checked here,
 * by the setup screens, the server and the migration script alike.
 */

const label = (what: string) => z.string().trim().min(1, `Give every ${what} a name`).max(30, `Keep ${what} names under 30 characters`)
// Entries refer to these keys, so a rename never touches old records. Bills store theirs in 20 characters.
const key = z.string().regex(/^[a-z0-9_-]{1,20}$/, 'Invalid key')

const mealType = z.object({
  key,
  name: label('meal'),
  /** How much one of these adds to a member's meal count. */
  weight: z.number({ message: 'Enter what each meal counts as' }).min(0, "A meal can't count as less than 0").max(10, 'A meal can count as 10 at most'),
  /** What "fill the day" enters for everyone. */
  defaultCount: z.number({ message: 'Enter the usual number for each meal' }).int('Use whole numbers for the usual meals').min(0).max(20),
  /** Removed from the forms, but still counted and named where it was used. */
  archived: z.boolean(),
})

const billCategory = z.object({
  key,
  name: label('bill'),
  kind: z.enum(['billable', 'regular']),
  archived: z.boolean(),
})

const split = z.enum(['equal', 'meals'])

type Item = { key: string; name: string; archived: boolean }

const listOf = <T extends z.ZodType<Item>>(item: T, what: string) =>
  z
    .array(item)
    .max(40, `That's too many ${what} types`)
    .refine((items) => items.some((i) => !i.archived), `Keep at least one ${what} type`)
    .refine((items) => new Set(items.map((i) => i.key)).size === items.length, `Two ${what} types share a key`)
    .refine((items) => {
      const names = items.filter((i) => !i.archived).map((i) => i.name.toLowerCase())
      return new Set(names).size === names.length
    }, `Two ${what} types have the same name`)

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export const messSettings = z.object({
  currency: z.string().trim().min(1, 'Enter a currency symbol').max(6, 'Keep the currency symbol under 7 characters'),
  timeZone: z.string().max(60).refine(isTimeZone, 'Choose a time zone from the list'),

  mealTypes: listOf(mealType, 'meal'),
  maxPerMeal: z.number({ message: 'Enter the most of one meal a person can have' }).int('Use a whole number for the most per meal').min(1, 'Allow at least 1 of each meal').max(20, 'Allow 20 of each meal at most'),
  /** How many days ahead a member has to change their own meals. 0 means the same day. */
  mealNoticeDays: z.number({ message: 'Choose how early meals must be changed' }).int().min(0).max(7),

  billCategories: listOf(billCategory, 'bill'),
  billSplit: z.object({ billable: split, regular: split }),
  usesRent: z.boolean(),
  usesPreviousDues: z.boolean(),

  approveMeals: z.boolean(),
  approveMoney: z.boolean(),
  membersAddBazar: z.boolean(),
  membersAddBills: z.boolean(),
})

export type MessSettings = z.infer<typeof messSettings>
export type MealType = MessSettings['mealTypes'][number]
export type BillCategory = MessSettings['billCategories'][number]
export type BillSplit = MessSettings['billSplit']

export const messName = z.string().trim().min(2, 'Enter a name for the mess').max(100, 'Keep the name under 100 characters')

// ── Starting points ────────────────────────────────────

const meal = (name: string, weight: number, defaultCount: number): MealType => ({ key: name.toLowerCase(), name, weight, defaultCount, archived: false })
const bill = (name: string, kind: BillCategory['kind']): BillCategory => ({ key: name.toLowerCase(), name, kind, archived: false })

const SHARED_FLAT: MessSettings = {
  currency: '৳',
  timeZone: 'Asia/Dhaka',
  mealTypes: [meal('Breakfast', 0.5, 0), meal('Lunch', 1, 1), meal('Dinner', 1, 1)],
  maxPerMeal: 3,
  mealNoticeDays: 0,
  billCategories: [bill('Electricity', 'billable'), bill('Gas', 'billable'), bill('Water', 'billable'), bill('Internet', 'billable'), bill('Other', 'regular')],
  billSplit: { billable: 'equal', regular: 'equal' },
  usesRent: true,
  usesPreviousDues: true,
  approveMeals: true,
  approveMoney: true,
  membersAddBazar: true,
  membersAddBills: true,
}

type MessTypeInfo = { label: string; description: string; settings: MessSettings }

/** Only fill in the setup form. After that, the mess's own settings are what counts. */
export const MESS_TYPES = {
  shared: {
    label: 'Shared flat or bachelor mess',
    description: 'Friends or colleagues sharing rent, bills and cooking.',
    settings: SHARED_FLAT,
  },
  hostel: {
    label: 'Student hostel',
    description: 'Three meals a day, booked a day ahead. The manager records the money.',
    settings: {
      ...SHARED_FLAT,
      mealTypes: [meal('Breakfast', 0.5, 1), meal('Lunch', 1, 1), meal('Dinner', 1, 1)],
      maxPerMeal: 2,
      mealNoticeDays: 1,
      billCategories: [bill('Cook', 'billable'), bill('Cleaning', 'billable'), bill('Electricity', 'billable'), bill('Gas', 'billable'), bill('Internet', 'billable'), bill('Other', 'regular')],
      membersAddBazar: false,
      membersAddBills: false,
    },
  },
  office: {
    label: 'Office or workplace lunch',
    description: 'Lunch only and no rent. Costs are shared by meals eaten.',
    settings: {
      ...SHARED_FLAT,
      mealTypes: [meal('Lunch', 1, 1)],
      maxPerMeal: 5,
      mealNoticeDays: 1,
      billCategories: [bill('Cook', 'billable'), bill('Gas', 'billable'), bill('Supplies', 'regular'), bill('Other', 'regular')],
      billSplit: { billable: 'meals', regular: 'meals' },
      usesRent: false,
      membersAddBazar: false,
      membersAddBills: false,
    },
  },
  other: {
    label: 'Something else',
    description: 'Start simple and set everything yourself.',
    settings: {
      ...SHARED_FLAT,
      mealTypes: [meal('Lunch', 1, 1), meal('Dinner', 1, 1)],
      billCategories: [bill('Other', 'regular')],
      usesRent: false,
    },
  },
} satisfies Record<string, MessTypeInfo>

export type MessType = keyof typeof MESS_TYPES
export const MESS_TYPE_KEYS = Object.keys(MESS_TYPES) as [MessType, ...MessType[]]

/** Fills in anything added to the settings since this mess last saved them. */
export function completeSettings(saved: Partial<MessSettings>): MessSettings {
  return { ...SHARED_FLAT, ...saved }
}

/** Rows added by mistake and left empty, so they don't need a name before saving. */
export function dropBlankItems(settings: MessSettings): MessSettings {
  const named = <T extends Item>(items: T[]) => items.filter((item) => item.name.trim() !== '')
  return { ...settings, mealTypes: named(settings.mealTypes), billCategories: named(settings.billCategories) }
}

/** Anything left out of a new list is hidden rather than lost, because old entries may still use it. */
export function keepRemoved<T extends Item>(before: T[], after: T[]): T[] {
  const kept = new Set(after.map((item) => item.key))
  return [...after, ...before.filter((item) => !kept.has(item.key)).map((item) => ({ ...item, archived: true }))]
}
