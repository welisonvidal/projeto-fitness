/* Service worker: app 100% offline + cache de mapas (tiles) */
const APP_CACHE = "trilha-app-v1";
const TILE_CACHE = "tiles-v1";
const TILE_HOSTS = ["tile.openstreetmap.org"];
const MAX_TILES = 6000;

// PNG transparente 1x1 (quando o tile não existe offline)
const BLANK =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((c) => c.add("/"))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== APP_CACHE && k !== TILE_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function trimTiles(cache) {
  const keys = await cache.keys();
  if (keys.length > MAX_TILES) {
    const extra = keys.length - MAX_TILES;
    for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
  }
}

async function tileHandler(request) {
  const cache = await caches.open(TILE_CACHE);
  const hit = await cache.match(request.url);
  if (hit) return hit;
  try {
    const res = await fetch(request);
    if (res && (res.ok || res.type === "opaque")) {
      cache.put(request.url, res.clone()).then(() => trimTiles(cache));
    }
    return res;
  } catch {
    const bin = Uint8Array.from(atob(BLANK), (c) => c.charCodeAt(0));
    return new Response(bin, {
      status: 200,
      headers: { "Content-Type": "image/png" },
    });
  }
}

async function navigationHandler(request) {
  const cache = await caches.open(APP_CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put("/", res.clone());
    return res;
  } catch {
    return (
      (await cache.match(request)) ||
      (await cache.match("/")) ||
      new Response("Offline", { status: 503 })
    );
  }
}

async function staticHandler(request) {
  const cache = await caches.open(APP_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch {
    return new Response("", { status: 504 });
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (TILE_HOSTS.includes(url.hostname)) {
    event.respondWith(tileHandler(req));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    event.respondWith(navigationHandler(req));
    return;
  }
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/pwa-icon/") ||
    /\.(png|svg|ico|woff2?|css|js|webmanifest)$/.test(url.pathname) ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(staticHandler(req));
  }
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data && data.type === "CACHE_URLS" && Array.isArray(data.urls)) {
    event.waitUntil(
      caches.open(APP_CACHE).then((cache) =>
        Promise.all(
          data.urls.map((u) =>
            cache.match(u).then((hit) => (hit ? null : cache.add(u).catch(() => {}))),
          ),
        ),
      ),
    );
  }
});
