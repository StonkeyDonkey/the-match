// Added to the app's service worker (vite.config.ts, importScripts): shows notifications.
// Newer iPhones show them by themselves from the same message; this covers everything else.
self.addEventListener('push', (event) => {
  let n = {}
  try { n = event.data.json().notification } catch { /* still show something: iPhones punish silent pushes */ }
  event.waitUntil(self.registration.showNotification(n.title || 'The Match', {
    body: n.body || '', icon: 'icons/icon-192.png', data: n.navigate || self.registration.scope,
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then((open) => (open[0] ? open[0].focus() : self.clients.openWindow(event.notification.data))))
})
