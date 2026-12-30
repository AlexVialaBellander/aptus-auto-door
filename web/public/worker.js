// Shows what the door tells us, also when the page is closed. A tap opens the page with this phone's own key.
self.addEventListener("push", (event) => {
  const { title, body, tag, url } = event.data.json()
  const look = { body, icon: "/icon.png", data: url, ...(tag && { tag, renotify: true }) }
  event.waitUntil(self.registration.showNotification(title, look))
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const show = async () => {
    const [page] = await self.clients.matchAll({ type: "window", includeUncontrolled: true })
    if (!page) return self.clients.openWindow(event.notification.data)
    page.postMessage("door")
    return page.focus()
  }
  event.waitUntil(show())
})
