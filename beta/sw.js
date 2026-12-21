// sw.js — lets the app open with no internet.
// Strategy: NETWORK FIRST. When online, always fetch the newest files (so updates
// show up right away); when offline, use the copy saved on the iPad.
// Bump VERSION on each release so old caches get cleaned up.
const VERSION = '1.2.0';
const PREFIX = 'psm|' + self.registration.scope + '|';
const CACHE = PREFIX + VERSION;
const FILES = [
  './', './index.html', './parents.html', './css/app.css', './manifest.webmanifest',
  './js/main.js', './js/skin.js', './js/templates.js', './js/history.js', './js/storage.js', './js/viewer3d.js', './js/export.js',
  './js/vendor/three.module.min.js', './icons/icon-180.png', './icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
