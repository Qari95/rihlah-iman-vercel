const CACHE_NAME = 'rihlah-iman-v145';
const APP_SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache serverless API proxy calls or streamable audio files (preserves HTTP Range requests)
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/audio/')) return;

  // Same-origin files: Network-First for HTML & manifest/sw so updates arrive immediately
  if (url.origin === self.location.origin) {
    const isHtmlOrCore = req.mode === 'navigate'
      || url.pathname === '/'
      || url.pathname.endsWith('.html')
      || url.pathname.endsWith('manifest.json');

    if (isHtmlOrCore) {
      event.respondWith(
        fetch(req, { cache: 'no-store' })
          .then((resp) => {
            if (resp && resp.status === 200) {
              const clone = resp.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, clone));
            }
            return resp;
          })
          .catch(() => caches.match(req).then((c) => c || caches.match('./index.html')))
      );
      return;
    }

    // Icons & other static same-origin assets: Cache-First with background refresh
    event.respondWith(
      caches.match(req).then((cached) => {
        const net = fetch(req).then((resp) => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          }
          return resp;
        }).catch(() => cached);
        return cached || net;
      })
    );
  }
});
