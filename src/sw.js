// Service worker template. The build (vite.config.ts) fills in the cache name
// and the file list, and writes the result to dist/sw.js.
const CACHE = '__CACHE__';
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('calc-') && k !== CACHE).map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

// Cache first: everything the app needs is in the cache, so it starts offline.
// ignoreVary: servers often send "Vary: Origin", and module scripts are requested
// with an Origin header that the cached request (from addAll) does not have.
const MATCH = { ignoreSearch: true, ignoreVary: true };

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, MATCH).then((hit) =>
      hit ?? fetch(req).catch(() =>
        req.mode === 'navigate' ? caches.match('./', MATCH) : Response.error(),
      ),
    ),
  );
});
