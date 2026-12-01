/* Keystride · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Offline support: cache the app's own files and serve them from the cache.
// Nothing else is fetched. Change VERSION whenever the app's files change.
const VERSION = "0.1.1";
const CACHE = `keystride-${VERSION}`;

/** Every file the app needs, relative to this script (works under any sub-path). */
const FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "src/version.js",
  "src/app/main.js",
  "src/core/layouts.js",
  "src/core/lessons.js",
  "src/core/progress.js",
  "src/core/session.js",
  "src/core/textgen.js",
  "src/core/weak.js",
  "src/core/words.js",
  "src/ui/chart.js",
  "src/ui/keyboard.js",
  "src/ui/styles.css",
];

const sw = /** @type {any} */ (self);

sw.addEventListener("install", (/** @type {any} */ event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => sw.skipWaiting()),
  );
});

sw.addEventListener("activate", (/** @type {any} */ event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("keystride-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => sw.clients.claim()),
  );
});

sw.addEventListener("fetch", (/** @type {any} */ event) => {
  /** @type {Request} */
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        return await fetch(req);
      } catch {
        // Offline and not cached: for a page, show the app.
        if (req.mode === "navigate") {
          const page = await cache.match("index.html");
          if (page) return page;
        }
        return new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
      }
    }),
  );
});
