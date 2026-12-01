// Loaded into the app's service worker (vite.config.ts > workbox.importScripts).
// Shows reminders sent by the `push` function and opens the right screen when one is tapped.
self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = { title: 'Life OS', body: event.data && event.data.text() } }
  event.waitUntil(self.registration.showNotification(data.title || 'Life OS', {
    body: data.body || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag, // the same reminder never stacks
    data: { url: data.url || '/' },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const win = wins.find((w) => new URL(w.url).origin === self.location.origin)
    if (win) { await win.focus(); return win.navigate(url) }
    return self.clients.openWindow(url)
  })())
})
