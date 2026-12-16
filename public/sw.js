/* OppScout service worker: shows push notifications and opens the right page when one is tapped.
   It caches nothing, so every page always comes fresh from the server. Registered by service-worker-registrar.tsx. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

function sameOriginPath(value) {
  try {
    const url = new URL(value || "/feed", self.location.origin);
    return url.origin === self.location.origin ? url.pathname + url.search + url.hash : "/feed";
  } catch {
    return "/feed";
  }
}

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : "" }; }
  const title = data.title || "OppScout";
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || "You have a new update on OppScout.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    data: { url: sameOriginPath(data.url) },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = sameOriginPath(event.notification.data && event.notification.data.url);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin && "focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(path).catch(() => undefined);
        return;
      }
    }
    await self.clients.openWindow(path);
  })());
});

// Browsers sometimes replace a subscription; save the new one so notifications keep arriving.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    const options = event.oldSubscription && event.oldSubscription.options;
    const subscription = event.newSubscription || (options ? await self.registration.pushManager.subscribe(options) : null);
    if (!subscription) return;
    await fetch("/api/v1/notifications/push", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(subscription.toJSON()),
    }).catch(() => undefined);
  })());
});
