import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculateMonth, round2, type MemberActivity } from './balance.ts'

let nextId = 1
const member = (fields: Partial<MemberActivity> = {}): MemberActivity => ({
  memberId: nextId++,
  memberName: 'Member',
  active: true,
  meals: 0,
  rent: 0,
  previousBalance: 0,
  bazarContribution: 0,
  expenseContribution: 0,
  deposit: 0,
  ...fields,
})
const noExpenses = { regular: 0, billable: 0 }

test('net due includes meals, shares, rent and previous balance, less everything paid', () => {
  const { summary, members } = calculateMonth(
    [
      member({ meals: 40, rent: 3000, previousBalance: 200, bazarContribution: 1000, expenseContribution: 300, deposit: 3500 }),
      member({ meals: 60, bazarContribution: 5000 }),
    ],
    { regular: 200, billable: 800 },
  )

  assert.equal(summary.mealRate, 60)
  assert.equal(members[0].mealCost, 2400)
  assert.equal(members[0].expenseShare, 500)
  assert.equal(members[0].totalCharges, 6100)
  assert.equal(members[0].totalPaid, 4800)
  assert.equal(members[0].netDue, 1300)
  assert.equal(members[1].netDue, -900) // 3600 meals + 500 share - 5000 bazar
})

test('a member who paid more than their charges gets money back', () => {
  const { members } = calculateMonth([member({ rent: 1000, deposit: 1500 })], noExpenses)
  assert.equal(members[0].netDue, -500)
})

test('inactive members share expenses only if they ate, and count in the split when they do', () => {
  const { summary, members, totals } = calculateMonth(
    [member(), member(), member({ active: false, meals: 1 }), member({ active: false, deposit: 50 }), member({ active: false })],
    { regular: 0, billable: 900 },
  )
  assert.equal(summary.memberCount, 2)
  assert.equal(summary.sharingCount, 3)
  assert.deepEqual(members.map((m) => m.billableShare), [300, 300, 300, 0]) // the one with no activity is left out
  assert.equal(totals.billableShare, 900)
})

test('meal costs use the exact rate, so they add up to the bazar total', () => {
  const { summary, totals } = calculateMonth([member({ meals: 100, bazarContribution: 1000 }), member({ meals: 200 })], noExpenses)
  assert.equal(summary.mealRate, 3.33)
  assert.equal(totals.mealCost, 1000)
})

test('what members still owe equals what the mess has not yet collected', () => {
  const { totals } = calculateMonth(
    [
      member({ meals: 30, rent: 2000, bazarContribution: 1500, deposit: 1000 }),
      member({ meals: 20, rent: 2500, previousBalance: 100, expenseContribution: 400 }),
    ],
    { regular: 100, billable: 700 }, // 800 spent, 400 of it by a member
  )
  assert.equal(totals.netDue, round2(2000 + 2500 + 100 + (800 - 400) - 1000))
})

test('an empty month is all zeros', () => {
  const { summary, members, totals } = calculateMonth([], { regular: 100, billable: 0 })
  assert.equal(summary.mealRate, 0)
  assert.equal(summary.sharingCount, 0)
  assert.deepEqual(members, [])
  assert.equal(totals.netDue, 0)
})

test('rounding never produces negative zero', () => {
  assert.ok(Object.is(round2(-0.001), 0))
})

test('each kind of bill can be shared by meals eaten instead of equally', () => {
  const people = [member({ meals: 30 }), member({ meals: 10 }), member()]
  const { members, totals } = calculateMonth(people, { regular: 300, billable: 400 }, { regular: 'equal', billable: 'meals' })
  assert.deepEqual(members.map((m) => m.billableShare), [300, 100, 0])
  assert.deepEqual(members.map((m) => m.regularShare), [100, 100, 100])
  assert.equal(totals.expenseShare, 700)
})

test('bills shared by meals are split equally while nobody has eaten', () => {
  const { summary, members } = calculateMonth([member(), member()], { regular: 0, billable: 100 }, { regular: 'meals', billable: 'meals' })
  assert.deepEqual(members.map((m) => m.billableShare), [50, 50])
  assert.equal(summary.billSplit.billable, 'equal')
})
