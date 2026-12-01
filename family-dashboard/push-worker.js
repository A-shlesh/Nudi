// Show privacy-preserving alerts and open the dashboard when tapped.

self.addEventListener("push", (event) => {
  let title = "Ajji needs your help";
  try { title = event.data?.json().title || title; } catch { /* Use the generic alert. */ }
  event.waitUntil(self.registration.showNotification(title, {
    icon: new URL("./icon.png", self.registration.scope).href,
    tag: "nudi-family",
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const dashboard = self.registration.scope;
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = tabs.find((tab) => tab.url.startsWith(dashboard));
    if (open) await open.focus();
    else await self.clients.openWindow(dashboard);
  })());
});
