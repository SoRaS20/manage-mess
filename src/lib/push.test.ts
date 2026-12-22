import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isPushService } from './push.ts'

test('accepts the push services browsers use', () => {
  for (const address of [
    'https://fcm.googleapis.com/fcm/send/abc:123',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
  ]) {
    assert.equal(isPushService(address), true, address)
  }
})

test('refuses every other address', () => {
  for (const address of [
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com:8443/abc',
    'https://fcm.googleapis.com@example.com/abc',
    'https://user@fcm.googleapis.com/abc',
    'https://fcm.googleapis.com.example.com/abc',
    'https://notfcm.googleapis.com/abc',
    'https://example.com/fcm.googleapis.com',
    'https://127.0.0.1/abc',
    'https://localhost/abc',
    'not an address',
    '',
  ]) {
    assert.equal(isPushService(address), false, address)
  }
})
