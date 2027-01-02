// BECCI Digital Passport Service Worker (Phase 4 PWA)
// STRICT PRIVACY RULE: Never cache authenticated pages, private member data, Passport data,
// identity documents (/api/doc, /api/media, /api/upload), or any /api/* responses.
const CACHE_NAME = "becci-static-v2";
const STATIC_ASSETS = [
  "/offline",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
  "/logo-symbol.svg",
  "/brand/becci-logo-navy.svg",
  "/brand/becci-logo-white.svg",
];

const PRIVATE_PREFIXES = [
  "/api/",
  "/dashboard",
  "/businesses",
  "/settings",
  "/notifications",
  "/messages",
  "/chapters",
  "/invoices",
  "/pay/",
  "/verification",
  "/profile",
  "/onboarding",
  "/register",
  "/verify-otp",
  "/sign-in",
  "/account-recovery",
  "/admin",
  "/app",
  "/join",
  "/login",
  "/p/",
  "/activities",
  "/discover",
  "/upgrade",
  "/certificate",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {}),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept or cache private/authenticated routes or APIs.
  if (PRIVATE_PREFIXES.some((p) => url.pathname.startsWith(p))) {
    if (req.mode === "navigate") {
      event.respondWith(
        fetch(req).catch(() => caches.match("/offline")),
      );
    }
    return;
  }

  // Navigations: network-first, fall back to /offline when disconnected.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() => caches.match("/offline")),
    );
    return;
  }

  // Immutable static assets & brand icons only.
  if (url.pathname.startsWith("/_next/static/") || STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        });
      }),
    );
  }
});

// Push notifications (direct messages). The payload never carries message text.
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = {}; }
  const url = typeof d.url === "string" && d.url.startsWith("/") ? d.url : "/messages";
  event.waitUntil((async () => {
    // Skip the alert when that chat is already open and in front.
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (wins.some((w) => w.focused && new URL(w.url).pathname + new URL(w.url).search === url)) return;
    await self.registration.showNotification(String(d.title || "BECCI"), {
      body: String(d.body || "New message"),
      tag: String(d.tag || "becci"),
      renotify: true,
      icon: "/icon-192.png",
      badge: "/logo-symbol.svg",
      data: { url },
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/messages";
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin && "focus" in w) {
        await w.focus();
        if ("navigate" in w) await w.navigate(url);
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
