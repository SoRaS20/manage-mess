import { z } from 'zod'

/** Validates server function input and reports the first problem as a readable message. */
export function input<T extends z.ZodTypeAny>(schema: T) {
  return (data: z.input<T>): z.output<T> => {
    const result = schema.safeParse(data)
    if (!result.success) throw new Error(result.error.issues[0]?.message ?? 'Invalid input')
    return result.data
  }
}

export const id = z.number({ message: 'Invalid ID' }).int('Invalid ID').positive('Invalid ID').max(2147483647, 'Invalid ID')

// Matches numeric(12, 2) in the database.
export const amount = z.number({ message: 'Enter a valid amount' }).min(0, "Amount can't be negative").max(9999999999.99, 'Amount is too large')

/** For carried-over balances, where a minus means the member is in credit. */
export const signedAmount = z.number({ message: 'Enter a valid amount' }).min(-9999999999.99, 'Amount is too large').max(9999999999.99, 'Amount is too large')

export const description = z.string().trim().max(255, 'Description must be 255 characters or fewer').optional()

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date')
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`)
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v)
  }, 'Enter a valid date')

export const mealCount = z.number().int('Meal count must be 0 to 3').min(0, 'Meal count must be 0 to 3').max(3, 'Meal count must be 0 to 3')

export const username = z.string().trim().min(3, 'Username must be at least 3 characters').max(50, 'Username must be 50 characters or fewer')
export const password = z.string().min(6, 'Password must be at least 6 characters').max(200, 'Password is too long')

export const idInput = input(z.object({ id }))
export const monthInput = input(z.object({ monthId: id }))
