import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dateOutsideMonth, isInMonth } from './entry-rules.ts'

const february = { year: 2028, monthNo: 2 }

test('a month runs from its first day to its last, leap day included', () => {
  assert.ok(isInMonth(february, '2028-02-01'))
  assert.ok(isInMonth(february, '2028-02-29'))
  assert.ok(!isInMonth(february, '2028-01-31'))
  assert.ok(!isInMonth(february, '2028-03-01'))
})

test('the same month of another year, or no date, is outside', () => {
  assert.ok(!isInMonth(february, '2027-02-10'))
  assert.ok(!isInMonth(february, ''))
})

test('the message names the month', () => {
  assert.equal(dateOutsideMonth(february), 'Choose a date in February 2028')
})
