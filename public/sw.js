// BECCI Digital Passport Service Worker (Phase 4 PWA)
// STRICT PRIVACY RULE: Never cache authenticated pages, private member data, Passport data,
// identity documents (/api/doc, /api/media, /api/upload), or any /api/* responses.
const CACHE_NAME = "becci-static-v1";
const STATIC_ASSETS = [
  "/offline",
  "/apple-touch-icon.png",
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
