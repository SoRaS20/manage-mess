import { activeOnly } from './meals.ts'
import type { BillSplit, MessSettings } from './mess-settings'

/** One thing members should know about how their mess works. */
type Rule = {
  key: string
  text: string
  /** Set when the rule decides what people owe. A new value means people should agree to it. */
  cost?: string | number
}

const sharedBy = (split: BillSplit['billable']) => (split === 'meals' ? 'by meals eaten' : 'equally')

function mealNotice(days: number): string {
  if (days === 0) return 'You can change your meals until the same day.'
  return `Change your meals at least ${days} ${days === 1 ? 'day' : 'days'} ahead.`
}

function addingMoney({ membersAddBazar, membersAddBills, approveMoney }: MessSettings): string {
  const allowed = [membersAddBazar && 'bazar', membersAddBills && 'bills'].filter(Boolean).join(' and ')
  if (!allowed) return 'Only the manager adds bazar and bills.'
  return `You can add ${allowed}. ${approveMoney ? 'It counts once the manager approves it.' : 'It counts straight away.'}`
}

/** The mess's settings in the words a member would use. */
function rulesOf(settings: MessSettings): Rule[] {
  const { mealTypes, billSplit, maxPerMeal, mealNoticeDays, approveMeals, usesRent, usesPreviousDues } = settings
  return [
    ...activeOnly(mealTypes).map((type) => ({ key: `meal:${type.key}`, text: `${type.name} counts as ${type.weight} ${type.weight === 1 ? 'meal' : 'meals'}.`, cost: type.weight })),
    { key: 'bazar', text: 'Bazar is shared by meals eaten.' },
    { key: 'billable', text: `Monthly bills are shared ${sharedBy(billSplit.billable)}.`, cost: billSplit.billable },
    { key: 'regular', text: `Daily costs are shared ${sharedBy(billSplit.regular)}.`, cost: billSplit.regular },
    { key: 'rent', text: usesRent ? 'Members pay rent.' : 'Rent is not collected here.' },
    { key: 'dues', text: usesPreviousDues ? 'Unpaid dues carry over to the next month.' : 'Dues do not carry over between months.' },
    { key: 'notice', text: mealNotice(mealNoticeDays) },
    { key: 'most', text: `You can have up to ${maxPerMeal} of each meal a day.` },
    { key: 'approveMeals', text: approveMeals ? 'The manager approves your meal changes.' : 'Your meal changes count straight away.' },
    { key: 'money', text: addingMoney(settings) },
  ]
}

export type RuleChanges = { changes: string[]; affectsCosts: boolean }

/** What members need to be told after the settings change. Used to warn the admin first, and then to tell everyone. */
export function compareRules(before: MessSettings, after: MessSettings): RuleChanges {
  const old = new Map(rulesOf(before).map((rule) => [rule.key, rule]))
  const current = rulesOf(after)
  const kept = new Set(current.map((rule) => rule.key))
  const changed = current.filter((rule) => rule.text !== old.get(rule.key)?.text)
  const stopped = activeOnly(before.mealTypes).filter((type) => !kept.has(`meal:${type.key}`))

  return {
    changes: [...changed.map((rule) => rule.text), ...stopped.map((type) => `${type.name} is no longer served.`)],
    affectsCosts: changed.some((rule) => rule.cost !== old.get(rule.key)?.cost),
  }
}

const bullets = (lines: string[]) => lines.map((line) => `• ${line}`).join('\n')

export const rulesChangedNotice = (changes: string[]) => `The mess's rules have changed:\n${bullets(changes)}`

export const welcomeNotice = (messName: string, settings: MessSettings) => `Welcome to ${messName}. This is how it works:\n${bullets(rulesOf(settings).map((rule) => rule.text))}`
