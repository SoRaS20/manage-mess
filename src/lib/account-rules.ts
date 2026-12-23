import { z } from 'zod'

// What a person's details have to look like. The sign-up form and the server both check these.

export const personName = z.string().trim().min(2, 'Name must be 2-100 characters').max(100, 'Name must be 2-100 characters')
export const username = z.string().trim().min(3, 'Username must be at least 3 characters').max(50, 'Username must be 50 characters or fewer')
export const password = z.string().min(6, 'Password must be at least 6 characters').max(200, 'Password is too long')

export const isPhone = (value: string) => /^[0-9+\-\s]{6,20}$/.test(value)

/** One way to reach someone: whichever they'd rather give. */
export const contact = z
  .string()
  .trim()
  .min(1, 'Enter your phone number or email')
  .max(255, 'Enter a valid phone number or email')
  .refine((v) => isPhone(v) || z.string().email().safeParse(v).success, 'Enter a valid phone number or email')
