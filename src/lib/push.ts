/** What a phone alert carries. `public/sw.js` reads this, so change both together. */
export type PushAlert = {
  title: string
  body: string
  /** Opened when the alert is tapped. */
  url: string
  /** A newer alert with the same tag replaces the older one. */
  tag: string
}

export const chatTag = (chatId: number) => `chat-${chatId}`

const NOTICE_TAG = 'notice-'
export const noticeTag = (noticeId: number) => `${NOTICE_TAG}${noticeId}`
export const isNoticeTag = (tag: string) => tag.startsWith(NOTICE_TAG)

const PUSH_SERVICES = ['fcm.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com']

/** Browsers tell us where to send their alerts. Only real push services count, so nobody can aim the server elsewhere. */
export function isPushService(address: string): boolean {
  if (!URL.canParse(address)) return false
  const { protocol, hostname, port, username } = new URL(address)
  return protocol === 'https:' && !port && !username && PUSH_SERVICES.some((service) => hostname === service || hostname.endsWith(`.${service}`))
}
