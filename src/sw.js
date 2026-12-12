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

// ignoreVary: servers often send "Vary: Origin", and module scripts are requested
// with an Origin header that the cached request (from addAll) does not have.
const MATCH = { ignoreSearch: true, ignoreVary: true };

/** How long to wait for the network before starting from the cache. */
const NETWORK_WAIT_MS = 3000;

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(req.mode === 'navigate' ? page(req) : asset(req));
});

/**
 * The page itself: network first, so a new version shows the first time you open
 * the app online. Offline, or on a very slow connection, the cached page starts.
 */
async function page(req) {
  const cached = () => caches.match('./', MATCH).then((hit) => hit ?? Response.error());
  try {
    const res = await Promise.race([
      fetch(req, { cache: 'no-cache' }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), NETWORK_WAIT_MS)),
    ]);
    if (!res.ok) return cached();
    return res;
  } catch {
    return cached();
  }
}

/**
 * Scripts, styles and icons: cache first. Their names change with every build, so a
 * cached file is never out of date; a new page simply asks for new names.
 */
async function asset(req) {
  const hit = await caches.match(req, MATCH);
  if (hit) return hit;
  try {
    return await fetch(req);
  } catch {
    return Response.error();
  }
}
