import { getRequestHost } from '@tanstack/react-start/server'
import { and, eq, gt, inArray, type SQL } from 'drizzle-orm'
import { sendNotification, WebPushError } from 'web-push'
import { db } from '../db'
import { members, pushSubscriptions, sessions, users } from '../db/schema'
import type { PushAlert } from '../lib/push'
import { logError } from './errors'
import { canSignIn, ownProfile } from './people'

const TIMEOUT_MS = 3000
const MAX_BODY_LENGTH = 200
const KEEP_TRYING_SECONDS = 24 * 60 * 60

/** Proves to the push services that alerts come from this app. Without these keys, alerts are switched off. */
export function pushKeys() {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = process.env
  return publicKey && privateKey ? { publicKey, privateKey } : null
}

/**
 * Sends an alert to every device where the recipients turned alerts on and are still signed in.
 * Long text is shortened. What it's about has already been saved, so a problem here must not look like that failed.
 */
export async function pushAlert(recipients: SQL | undefined, alert: PushAlert): Promise<void> {
  const keys = pushKeys()
  if (!keys) return
  try {
    const devices = await db
      .select({ endpoint: pushSubscriptions.endpoint, p256dh: pushSubscriptions.p256dh, auth: pushSubscriptions.auth })
      .from(pushSubscriptions)
      .innerJoin(sessions, eq(sessions.id, pushSubscriptions.sessionId))
      .innerJoin(users, eq(users.id, sessions.userId))
      .leftJoin(members, ownProfile)
      .where(and(recipients, canSignIn, gt(sessions.expiresAt, new Date())))
    if (devices.length === 0) return

    const { body } = alert
    const payload = JSON.stringify({ ...alert, body: body.length > MAX_BODY_LENGTH ? `${body.slice(0, MAX_BODY_LENGTH)}…` : body })
    const options = { vapidDetails: { subject: `https://${getRequestHost()}`, ...keys }, TTL: KEEP_TRYING_SECONDS, urgency: 'high', timeout: TIMEOUT_MS } as const
    const results = await Promise.allSettled(devices.map(({ endpoint, ...deviceKeys }) => sendNotification({ endpoint, keys: deviceKeys }, payload, options)))

    const gone: string[] = []
    results.forEach((result, i) => {
      if (result.status === 'fulfilled') return
      const status = result.reason instanceof WebPushError ? result.reason.statusCode : undefined
      if (status === 404 || status === 410) gone.push(devices[i].endpoint)
      else console.error('[push]', status ?? (result.reason as Error).message)
    })
    if (gone.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.endpoint, gone))
  } catch (error) {
    logError('push', error)
  }
}
