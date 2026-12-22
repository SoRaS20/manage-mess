import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MESS_TYPES } from './mess-settings.ts'
import { compareRules, welcomeNotice } from './rules.ts'

const { settings } = MESS_TYPES.shared
const [breakfast, lunch, dinner] = settings.mealTypes

test('nothing to say when nothing members care about changes', () => {
  assert.deepEqual(compareRules(settings, { ...settings, currency: '$' }), { changes: [], affectsCosts: false })
})

test('a new weight or split changes what people owe', () => {
  assert.deepEqual(compareRules(settings, { ...settings, mealTypes: [{ ...breakfast, weight: 1 }, lunch, dinner] }), { changes: ['Breakfast counts as 1 meal.'], affectsCosts: true })
  assert.equal(compareRules(settings, { ...settings, billSplit: { billable: 'meals', regular: 'equal' } }).affectsCosts, true)
})

test('renames, removed meals and approval rules are told but need no agreement', () => {
  assert.deepEqual(compareRules(settings, { ...settings, mealTypes: [{ ...breakfast, archived: true }, { ...lunch, name: 'Midday' }, dinner], approveMeals: false }), {
    changes: ['Midday counts as 1 meal.', 'Your meal changes count straight away.', 'Breakfast is no longer served.'],
    affectsCosts: false,
  })
})

test('the welcome covers every active meal', () => {
  const text = welcomeNotice('Green Road', { ...settings, mealTypes: [{ ...breakfast, archived: true }, lunch, dinner] })
  assert.match(text, /^Welcome to Green Road/)
  assert.match(text, /Lunch counts as 1 meal\./)
  assert.doesNotMatch(text, /Breakfast/)
})
