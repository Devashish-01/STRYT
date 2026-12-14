// STRYT service worker (vite-plugin-pwa injectManifest source).
// One SW that does BOTH: (1) Workbox precache/runtime caching for the PWA
// shell, and (2) web-push receive + notification tap routing. Previously these
// were split across a generated caching-only SW and a separate hand-written
// push SW that fought each other, which killed web push on the built app.

import { precacheAndRoute, cleanupOutdatedCaches } from "workbox-precaching";
import { registerRoute, NavigationRoute } from "workbox-routing";
import { NetworkOnly, CacheFirst } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";
import { clientsClaim } from "workbox-core";

// Activate a waiting update when the user clicks Reload or all old tabs close.
clientsClaim();

// ── Precache (self.__WB_MANIFEST is injected at build time) ──────────────────
// Drop precaches from previous Workbox versions/deploys so storage doesn't grow
// forever and a stale shell can't be resurrected.
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

// Deploy freshness probe — never serve from Cache Storage.
// ServiceWorkerUpdater fetches this to detect a new Vercel build even if the
// waiting SW hasn't activated yet. Must stay NetworkOnly (and out of precache).
registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname === "/version.json",
  new NetworkOnly()
);

// SPA navigation fallback → network first; cached shell ONLY when offline.
//
// Do NOT race a short timeout against fetch. A 3s timeout used to fall back to
// the precached index.html while the user was still online — that HTML points
// at the previous deploy's hashed chunks, so MapView (and everything else)
// looked "stuck on the old version" after a Vercel deploy on a slow phone.
registerRoute(
  new NavigationRoute(
    async ({ event }) => {
      try {
        const response = await fetch(event.request);
        if (response && response.ok) return response;
        throw new Error(`Navigation fetch failed: ${response && response.status}`);
      } catch (error) {
        // Fall back to the cached index.html if offline/network fails.
        // `ignoreSearch` matters: Workbox stores precached entries under a
        // revisioned URL (`/index.html?__WB_REVISION__=…`), so a bare
        // caches.match("/index.html") missed it and the offline fallback
        // silently did nothing.
        const cache = await caches.match("/index.html", { ignoreSearch: true });
        if (cache) return cache;
        throw error;
      }
    },
    { denylist: [/^\/api\//, /^\/supabase\//, /^\/version\.json$/] }
  )
);

// Remove private responses cached by earlier workers.
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.delete("supabase-api-cache"));
});

// Google Fonts — cache-first, long-lived
registerRoute(
  /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
  new CacheFirst({
    cacheName: "google-fonts-cache",
    plugins: [new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 365 * 24 * 60 * 60 })],
  })
);

// ── Web push ────────────────────────────────────────────────────────────────
self.addEventListener("push", function (event) {
  let data = { title: "STRYT", body: "You have a new notification", url: "/", type: "SYSTEM" };
  try {
    data = { ...data, ...event.data.json() };
  } catch {
    try { data.body = event.data.text(); } catch { /* use defaults */ }
  }

  const deepLink = data.url || data.deepLink || "/";
  const payload = {
    id: data.id,
    title: data.title,
    body: data.body,
    url: deepLink,
    type: data.type || "SYSTEM",
    entity_type: data.entity_type,
    entity_id: data.entity_id,
  };

  event.waitUntil(
    Promise.all([
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
        for (const c of cs) {
          if (c.url.includes(self.location.origin)) {
            c.postMessage({ ...payload, event: "PUSH_RECEIVED" });
          }
        }
      }),
      self.registration.showNotification(data.title, {
        body: data.body,
        // PNG, not SVG — several browsers silently drop SVG notification icons.
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        // Group bursts by type, except distinct follow requests (/followers) so one
        // requester's notification never overwrites another's in the browser tray.
        tag: data.type && deepLink === "/followers" && data.id
          ? `${data.type}:${data.id}`
          : data.type || "STRYT",
        renotify: true, // still alerts (sound/vibrate) when a tagged banner updates
        vibrate: [200, 100, 200],
        requireInteraction: false,
        data: { deepLink, type: data.type || "SYSTEM" },
      }),
    ])
  );
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  const deepLink = (event.notification.data && event.notification.data.deepLink) || "/";
  // The page records notification_opened from this; a tap that has to open a new window goes untracked.
  const notificationType = (event.notification.data && event.notification.data.type) || "SYSTEM";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
      for (const c of cs) {
        if (c.url.includes(self.location.origin) && "focus" in c) {
          c.postMessage({ type: "NAVIGATE", path: deepLink, notificationType });
          return c.focus();
        }
      }
      return self.clients.openWindow(deepLink);
    })
  );
});

// Kept as a manual escape hatch (and for any older client still posting it).
// The real activation path is the top-level skipWaiting()/clientsClaim() above
// — this message was never sent by anything in the app.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});
