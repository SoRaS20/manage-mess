import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { members, messes, months } from '../db/schema'
import { monthOf, todayIn } from '../lib/dates'
import { MESS_TYPE_KEYS, keepRemoved, messName, messSettings } from '../lib/mess-settings'
import { compareRules, rulesChangedNotice } from '../lib/rules'
import { attemptKey, clearOldAttempts, connection, countAttempt, HOUR } from './attempts'
import { createLogin } from './logins'
import { requireAdmin } from './middleware'
import { saveClosedMonths } from './month-balances'
import { everyone, notify } from './notify'
import { startSession } from './session'
import { input, password, personName, username } from './validation'

/** Mobile networks put many people behind one connection, so this leaves room for neighbours. */
const MAX_NEW_MESSES = 5

/**
 * Public by design: this is how a new mess signs up. Whoever does becomes its admin,
 * its first member and the manager of its first month.
 */
export const createMess = createServerFn({ method: 'POST' as const })
  .validator(
    input(z.object({ name: messName, type: z.enum(MESS_TYPE_KEYS), settings: messSettings, owner: z.object({ name: personName, username, password }) })),
  )
  .handler(async ({ data: { owner, ...mess } }) => {
    const today = todayIn(mess.settings.timeZone)
    await clearOldAttempts()

    const userId = await db.transaction(async (tx) => {
      // Inside the transaction, so a sign-up that fails isn't counted.
      await countAttempt({ key: attemptKey('new mess', connection()), max: MAX_NEW_MESSES, windowMs: 24 * HOUR, tooMany: 'Too many new messes from this internet connection.' }, tx)
      const [{ id: messId }] = await tx.insert(messes).values(mess).returning({ id: messes.id })
      const userId = await createLogin({ username: owner.username, password: owner.password, messId, role: 'ADMIN' }, tx)
      const [{ id: managerId }] = await tx
        .insert(members)
        .values({ messId, name: owner.name, joinDate: today, userId, createdBy: userId })
        .returning({ id: members.id })
      await tx.insert(months).values({ messId, ...monthOf(today), managerId, createdBy: userId })
      return userId
    })

    await startSession(userId)
    return { success: true }
  })

export const updateMess = createServerFn({ method: 'POST' as const })
  .middleware([requireAdmin])
  .validator(input(z.object({ name: messName, settings: messSettings })))
  .handler(async ({ data: { name, settings }, context: { user } }) => {
    // Months closed before balances were saved would otherwise be worked out with the new rules.
    await saveClosedMonths(user.mess)

    const before = user.mess.settings
    await db
      .update(messes)
      .set({
        name,
        settings: {
          ...settings,
          mealTypes: keepRemoved(before.mealTypes, settings.mealTypes),
          billCategories: keepRemoved(before.billCategories, settings.billCategories),
        },
        updatedBy: user.id,
      })
      .where(eq(messes.id, user.mess.id))

    const { changes, affectsCosts } = compareRules(before, settings)
    if (changes.length > 0) await notify(user, everyone, { body: rulesChangedNotice(changes), topic: 'rules', needsConsent: affectsCosts })
    return { success: true }
  })
