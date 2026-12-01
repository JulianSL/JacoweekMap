/* Offline cache: the whole app is a handful of static files, so cache them all on install
   and serve cache-first, refreshing in the background. Bump VERSION after changing files.
   Every network fetch skips the browser's HTTP cache (GitHub Pages lets it keep files for
   10 minutes), otherwise a new version could be installed with a mix of old and new files. */
var DATA_VERSION = '2026-12-01';   // set by the daily data-refresh workflow when exhibitor data changes
var VERSION = 'jcw-booth-finder-v10-' + DATA_VERSION;
var ASSETS = [
  './', './index.html', './css/app.css',
  './js/icons.js', './js/floorplan.js', './js/exhibitors.js', './js/app.js',
  './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(ASSETS.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(VERSION).then(function (cache) {
    return cache.match(req, { ignoreSearch: true }).then(function (hit) {
      var refresh = fetch(req, { cache: 'no-cache' }).then(function (res) { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(function () { return hit; });
      return hit || refresh;
    });
  }));
});
