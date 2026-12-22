import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mealTotal, usualMeals } from './meals.ts'
import { MESS_TYPES, completeSettings, keepRemoved, messSettings } from './mess-settings.ts'

const { settings } = MESS_TYPES.shared
const problem = (change: object) => messSettings.safeParse({ ...settings, ...change }).error?.issues[0].message

test('every mess type starts with valid settings', () => {
  for (const type of Object.values(MESS_TYPES)) assert.deepEqual(messSettings.parse(type.settings), type.settings)
})

test('the shared flat keeps the rules the app used to have built in', () => {
  assert.equal(mealTotal({ breakfast: 1, lunch: 1, dinner: 2 }, settings.mealTypes), 3.5)
  assert.deepEqual(usualMeals(settings), { breakfast: 0, lunch: 1, dinner: 1 })
})

test('settings that would break a mess are refused', () => {
  const [breakfast] = settings.mealTypes
  assert.match(problem({ mealTypes: [{ ...breakfast, archived: true }] }) ?? '', /at least one meal/)
  assert.match(problem({ mealTypes: [breakfast, { ...breakfast, key: 'other', name: 'breakfast' }] }) ?? '', /same name/)
  assert.match(problem({ mealTypes: [{ ...breakfast, weight: Number.NaN }] }) ?? '', /counts as/)
  assert.match(problem({ timeZone: 'Mars/Base' }) ?? '', /time zone/)
  assert.match(problem({ currency: ' ' }) ?? '', /currency/)
})

test('a removed meal type is hidden, so older meals still count', () => {
  const kept = keepRemoved(settings.mealTypes, settings.mealTypes.slice(1))
  assert.equal(kept.find((t) => t.key === 'breakfast')?.archived, true)
  assert.equal(mealTotal({ breakfast: 2 }, kept), 1)
})

test('settings added later are filled in for messes that never saved them', () => {
  assert.equal(completeSettings({ currency: '$' }).currency, '$')
  assert.equal(completeSettings({ currency: '$' }).maxPerMeal, settings.maxPerMeal)
})
