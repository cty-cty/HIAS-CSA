const home = self.registration.scope;
const assets = [
  'journey.webmanifest',
  'journey-192.png',
  'journey-512.png',
].map((path) => home + path);
const cacheName = 'hias-journey-v1';
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(
        [home, ...assets].map((url) => new Request(url, { cache: 'reload' })),
      );
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.hash = '';
  url.search = '';
  const key = url.href === home + 'index.html' ? home : url.href;
  if (key === home ? request.mode !== 'navigate' : !assets.includes(key))
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      try {
        const response = await fetch(request, { cache: 'no-cache' });
        if (
          response.ok &&
          !response.redirected &&
          (key !== home ||
            response.headers.get('content-type')?.includes('text/html'))
        ) {
          // Let Chrome consume the navigation body while the clone is cached.
          // Waiting for the cache write first can stall a cold browser start.
          event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
        }
        if (response.status >= 500) return (await cache.match(key)) || response;
        return response;
      } catch (error) {
        const saved = await cache.match(key);
        if (saved) return saved;
        throw error;
      }
    })(),
  );
});
