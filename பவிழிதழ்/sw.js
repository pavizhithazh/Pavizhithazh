const CACHE_NAME = "pavizhithazh-pwa-v6";
const APP_SHELL = [
  "/", "/index.html", "/kavithai.html", "/kathai.html", "/katturai.html",
  "/ilakkiya-vimarsanam.html", "/kulandhai.html", "/authors.html", "/about.html",
  "/archives.html", "/certificates.html", "/manifest.webmanifest", "/images/logo.svg",
  "/images/pavizhithazh-pigeon-logo.png", "/css/styles.css", "/js/script.js", "/js/pwa.js"
];
const PRIVATE_PATHS = ["/admin.html"];
const isFreshAsset = path => /\.(?:js|mjs|css)$/i.test(path);
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith("pavizhithazh-") && key !== CACHE_NAME).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/") ||
      url.pathname.includes("admin") || url.pathname.endsWith(".xml")) return;
  if (PRIVATE_PATHS.some(path => url.pathname === path)) return;

  // JavaScript and CSS must refresh from the server first. Cache-first can leave
  // older phones running an outdated script after a site update.
  if (isFreshAsset(url.pathname)) {
    event.respondWith(fetch(request, { cache: "no-store" }).then(response => {
      if (response.ok && response.type === "basic") {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(async () => (await caches.match(request)) || Response.error()));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(fetch(request, { cache: "no-store" }).then(response => {
      if (response.ok && response.type === "basic") {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(async () => (await caches.match(request)) || (await caches.match("/index.html"))));
    return;
  }

  event.respondWith(caches.match(request).then(cached => {
    if (cached) return cached;
    return fetch(request).then(response => {
      if (response.ok && response.type === "basic") {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      }
      return response;
    });
  }));
});
