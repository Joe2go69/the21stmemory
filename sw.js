// 21st Memory service worker — offline for visited pages, fast static assets.
// Pages and JSON are network-first so new topics show up. Images, CSS, and JS stay cached.
const CACHE = '21m-v13';

function store(request, response) {
  if (response && response.ok) {
    const copy = response.clone();
    caches.open(CACHE).then((c) => c.put(request, copy));
  }
  return response;
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/index.html', '/codex.html', '/listen/', '/news/', '/radio/', '/comics/', '/books.html'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const fresh = e.request.mode === 'navigate'
    || url.pathname.endsWith('.json')
    || e.request.cache === 'no-cache'
    || e.request.cache === 'reload'
    || e.request.cache === 'no-store';
  if (fresh) {
    e.respondWith(fetch(e.request).then((r) => store(e.request, r)).catch(() => caches.match(e.request).then((hit) => {
      if (hit) return hit;
      if (e.request.mode === 'navigate') return caches.match('/index.html');
      return new Response('', { status: 504, statusText: 'Offline' });
    })));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
    if (r.ok && /\.(css|js|webp|png|jpg|jpeg|woff2)$/.test(url.pathname)) store(e.request, r);
    return r;
  })));
});
