/* Nattu Vandi install/offline worker.
 * NEVER cache API calls, authenticated HTML, RSC payloads, session tokens,
 * customer bookings, or mutations. Nothing is queued for later submission.
 */
const CACHE = "nattu-public-install-v2";
const PUBLIC_ASSETS = ["/offline.html", "/icons/app-192.png", "/icons/app-512.png", "/icons/apple-touch-icon.png", "/icons/maskable-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PUBLIC_ASSETS)));
  // Updates wait for the user's consent; don't reload an active booking form.
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("nattu-public-install-") && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") event.waitUntil(self.skipWaiting());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (request.headers.has("authorization") || request.headers.has("x-nattu-vandi-session")) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => {
      const fallback = await caches.match("/offline.html", { cacheName: CACHE });
      return fallback || new Response("Nattu Vandi needs an internet connection. Reconnect and reload.", {
        status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }));
    return;
  }

  if (!url.search && PUBLIC_ASSETS.includes(url.pathname)) {
    event.respondWith(caches.match(request, { cacheName: CACHE }).then((cached) => cached || fetch(request)));
  }
});
