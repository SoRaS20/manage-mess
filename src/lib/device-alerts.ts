import { getPushKey, removePushSubscription, savePushSubscription } from '@/server/push-subscriptions'

/**
 * Alerts on this device while the app is closed.
 * `install` means an iPhone or iPad, where they only work once the app is on the Home Screen.
 */
export type DeviceAlerts = 'on' | 'off' | 'blocked' | 'install' | 'unavailable'

// Who turned alerts on, so the next person to sign in on a shared device starts with them off.
const OWNER_KEY = 'alerts-for'

const isAppleTouch = () => /iphone|ipad/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches
const isSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

async function currentSubscription() {
  if (!isSupported()) return null
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

async function save(subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON()
  await savePushSubscription({ data: { endpoint: endpoint ?? '', p256dh: keys?.p256dh ?? '', auth: keys?.auth ?? '' } })
}

/** Also passes on this device's address again, since browsers change it and signing in starts afresh. */
export async function checkDeviceAlerts(userId: number): Promise<DeviceAlerts> {
  if (!(await getPushKey())) return 'unavailable'
  if (!isSupported()) return isAppleTouch() && !isInstalled() ? 'install' : 'unavailable'
  if (Notification.permission === 'denied') return 'blocked'
  const subscription = await currentSubscription()
  if (!subscription || Notification.permission !== 'granted' || localStorage.getItem(OWNER_KEY) !== String(userId)) return 'off'
  await save(subscription)
  return 'on'
}

export async function turnOnDeviceAlerts(userId: number) {
  // Browsers only ask right after a tap, so this comes first.
  if ((await Notification.requestPermission()) !== 'granted') throw new Error("Your browser didn't allow alerts.")
  const key = await getPushKey()
  if (!key) throw new Error("Alerts aren't available right now.")

  await (await currentSubscription())?.unsubscribe()
  await navigator.serviceWorker.register('/sw.js')
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => {
    throw new Error("This browser couldn't turn on alerts. Try another browser, such as Chrome.")
  })
  await save(subscription)
  localStorage.setItem(OWNER_KEY, String(userId))
}

export async function turnOffDeviceAlerts() {
  await removePushSubscription()
  await forgetDevice()
}

/** For signing out, which already ends alerts on the server. */
export async function forgetDevice() {
  localStorage.removeItem(OWNER_KEY)
  await (await currentSubscription())?.unsubscribe()
}

/** Clears alerts from the phone once what they're about has been read in the app. */
export async function clearDeviceAlerts(matches: (tag: string) => boolean) {
  if (!isSupported()) return
  const registration = await navigator.serviceWorker.getRegistration()
  const shown = await registration?.getNotifications()
  shown?.filter((alert) => matches(alert.tag)).forEach((alert) => alert.close())
}
