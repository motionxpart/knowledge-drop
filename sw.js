/* Knowledge Drop service worker — installable app, offline mode, and push notifications.
   Bump VERSION whenever you change files, so phones pick up the new version. */
const VERSION = "kd-v6";
const SHELL = [
  "./", "index.html", "styles.css", "app.js", "notify.js", "config.js", "firebase-config.js",
  "data/sessions.js", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png"
];

// ── Push notifications (Firebase Cloud Messaging) ─────────
try {
  importScripts(
    "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js",
    "https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js",
    "firebase-config.js"
  );
  firebase.initializeApp(self.KD_FIREBASE);
  firebase.messaging().onBackgroundMessage((payload) => showDrop(payload.data || {}));
} catch (e) {
  // Offline or blocked: the site still works, just without push.
}

function showDrop(d) {
  return self.registration.showNotification(d.title || "Knowledge Drop", {
    body: d.body || "",
    icon: "icons/icon-192.png",
    badge: "icons/icon-192.png",
    tag: d.tag || undefined,
    data: { url: d.url || "./" }
  });
}

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.registration.scope)) { await w.navigate(url).catch(() => {}); return w.focus(); }
    }
    return clients.openWindow(url);
  })());
});

// ── Offline cache ─────────────────────────────────────────
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first, always checking the server for a newer copy (so new sessions and
// changes show up right away). Cached copy is only the offline fallback. Our own files only.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: "no-cache" })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
