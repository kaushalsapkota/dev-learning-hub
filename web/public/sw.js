// Flat Finder's service worker: repeat visits start from the browser's own copy.
// - assets/ (file names carry a content hash, so they never change): cache first
// - data/, models/, weekly/: the saved copy at once, refreshed in the background for next time
// - pages: the network first, the saved copy when offline
// Other sites (map tiles, fonts, weather) are left to the browser. Open the site with ?nosw to switch this off.
const CACHE = 'ff-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const put = async (req, res) => {
  if (res && res.ok && res.type === 'basic') (await caches.open(CACHE)).put(req, res.clone());
  return res;
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (/\/assets\//.test(path)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res))));
  } else if (/\/(data|models|weekly)\//.test(path)) {
    e.respondWith(caches.match(req).then((hit) => {
      const fresh = fetch(req).then((res) => put(req, res)).catch(() => hit);
      if (hit) { e.waitUntil(fresh); return hit; }
      return fresh;
    }));
  } else if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => put(req, res)).catch(() => caches.match(req)));
  }
});
