import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contact } from './account-rules.ts'

test('a phone number or an email will do', () => {
  for (const value of ['01712345678', '+880 1712-345678', 'asha@example.com', '  asha@example.com ']) assert.equal(contact.parse(value), value.trim())
})

test('anything else is explained', () => {
  for (const value of ['asha', '123', 'asha@', 'call me 01712345678']) assert.equal(contact.safeParse(value).error?.issues[0].message, 'Enter a valid phone number or email')
  assert.equal(contact.safeParse(' ').error?.issues[0].message, 'Enter your phone number or email')
})
