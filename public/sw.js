// Runs in the background, even with the app closed, to show alerts. It stores nothing and never touches page loads.

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

const openWindows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true })

// The alert is a `PushAlert` from src/lib/push.ts.
async function showAlert({ title, body, url, tag }) {
  const inApp = (await openWindows()).some((w) => w.visibilityState === 'visible')
  const subscription = await self.registration.pushManager.getSubscription()
  const mustShow = subscription?.endpoint.includes('push.apple.com')
  // The app has its own sound and count while it's on screen. Apple cuts off apps that receive an alert without showing it.
  if (inApp && !mustShow) return
  await self.registration.showNotification(title, { body, tag, renotify: true, icon: '/icon-192.png', badge: '/badge-96.png', data: { url } })
}

self.addEventListener('push', (event) => event.waitUntil(showAlert(event.data.json())))

async function openApp(url) {
  const [open] = await openWindows()
  if (!open) return self.clients.openWindow(url)
  await open.focus()
  return open.navigate(url)
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(openApp(event.notification.data.url))
})
