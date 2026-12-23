import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { members, messes, months } from '../db/schema'
import { contact, isPhone, password, personName, username } from '../lib/account-rules'
import { monthOf, todayIn } from '../lib/dates'
import { MESS_TYPE_KEYS, keepRemoved, messName, messSettings } from '../lib/mess-settings'
import { compareRules, rulesChangedNotice } from '../lib/rules'
import { attemptKey, clearOldAttempts, connection, countAttempt, HOUR } from './attempts'
import { claimInvite, findOpenInvite } from './invites'
import { createLogin } from './logins'
import { requireAdmin } from './middleware'
import { saveClosedMonths } from './month-balances'
import { everyone, notify } from './notify'
import { startSession } from './session'
import { input } from './validation'

/** Mobile networks put many people behind one connection, so this leaves room for neighbours. */
const MAX_NEW_MESSES = 5

/** Public by design: a new manager checks the username they were given before filling in the rest. */
export const checkUsername = createServerFn({ method: 'POST' as const })
  .validator(input(z.object({ username })))
  .handler(async ({ data }) => {
    const invite = await findOpenInvite(data.username)
    return { username: invite.username }
  })

/**
 * Public by design: this is how a new mess signs up, with a username the app's admin gave out.
 * Whoever does becomes its admin, its first member and the manager of its first month.
 */
export const createMess = createServerFn({ method: 'POST' as const })
  .validator(
    input(z.object({ name: messName, type: z.enum(MESS_TYPE_KEYS), settings: messSettings, owner: z.object({ name: personName, contact, username, password }) })),
  )
  .handler(async ({ data: { owner, ...mess } }) => {
    const today = todayIn(mess.settings.timeZone)
    await clearOldAttempts()
    const invite = await findOpenInvite(owner.username)

    const userId = await db.transaction(async (tx) => {
      // Inside the transaction, so a sign-up that fails isn't counted.
      await countAttempt({ key: attemptKey('new mess', connection()), max: MAX_NEW_MESSES, windowMs: 24 * HOUR, tooMany: 'Too many new messes from this internet connection.' }, tx)
      const [{ id: messId }] = await tx.insert(messes).values({ ...mess, contact: owner.contact }).returning({ id: messes.id })
      // First, because the username is reserved until then.
      await claimInvite(invite.id, messId, tx)
      const userId = await createLogin({ username: invite.username, password: owner.password, messId, role: 'ADMIN' }, tx)
      const [{ id: managerId }] = await tx
        .insert(members)
        .values({ messId, name: owner.name, phone: isPhone(owner.contact) ? owner.contact : null, joinDate: today, userId, createdBy: userId })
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
