import { or } from 'drizzle-orm'
import { formatDay } from '../lib/dates'
import { formatMoney } from '../lib/format'
import { managersOf, memberIs, notify, userIs } from './notify'
import type { SessionUser } from './session'

/** The parts of a meal, bazar, bill or deposit row needed to tell people about it. */
type EntryRow = {
  monthId: number
  createdBy: number | null
  memberId?: number
  paidById?: number | null
  amount?: string
  description?: string | null
  recordDate?: string
}

export type EntryNoun = 'meals' | 'bazar' | 'bill' | 'deposit'

function describe(user: SessionUser, noun: EntryNoun, entry: EntryRow): string {
  if (entry.recordDate) return `${noun} for ${formatDay(entry.recordDate)}`
  const amount = formatMoney(Number(entry.amount), user.mess.settings.currency)
  return `${noun} of ${amount}${entry.description ? ` (${entry.description})` : ''}`
}

/** Whoever the entry belongs to, and whoever added it. */
function owners({ memberId, paidById, createdBy }: EntryRow) {
  const member = memberId ?? paidById ?? null
  return or(member === null ? undefined : memberIs(member), createdBy === null ? undefined : userIs(createdBy))
}

/** "Approved bazar of ৳450 (Fish)." */
export async function tellOwner(user: SessionUser, action: 'Approved' | 'Rejected' | 'Deleted' | 'Recorded', noun: EntryNoun, entry: EntryRow) {
  const audience = owners(entry)
  if (!audience) return
  await notify(user, audience, { body: `${action} ${describe(user, noun, entry)}.`, page: noun === 'meals' ? '/meals' : '/money', monthId: entry.monthId })
}

/** Only a new amount is worth telling: it changes what someone owes. */
export async function tellOwnerOfNewAmount(user: SessionUser, noun: EntryNoun, before: EntryRow, amount: number | undefined) {
  const audience = owners(before)
  if (!audience || amount === undefined || amount === Number(before.amount)) return
  await notify(user, audience, {
    body: `Changed ${describe(user, noun, before)} to ${formatMoney(amount, user.mess.settings.currency)}.`,
    page: '/money',
    monthId: before.monthId,
  })
}

/** Tells the month's manager and the admins that something needs approving. */
export async function tellManagers(user: SessionUser, month: { managerId: number | null }, noun: EntryNoun, entry: EntryRow & { status: string }) {
  if (entry.status !== 'pending') return
  // Members set meals one tap at a time, so those are announced once until read.
  const notice = noun === 'meals' ? { body: 'Changed their meals. Please approve or reject them.', topic: 'meals' as const } : { body: `Added ${describe(user, noun, entry)}. Please approve or reject it.` }
  await notify(user, managersOf(month), { ...notice, page: '/', monthId: entry.monthId })
}
