/* Kajo & Bon POS service worker: keeps the cashier working without internet. API calls are never cached. */
var V = 'kajo-pos-3.6.0';
var SHELL = ['./', 'pos.css?v=3.6.0', 'pos.js?v=3.6.0', 'print.js?v=3.6.0', '../assets/js/promo.js?v=3.6.0', '../assets/js/i18n.js?v=3.6.0', '../assets/js/i18n-en.js?v=3.6.0', '../assets/vendor/qrcode.js?v=3.6.0', 'manifest.webmanifest', '../assets/fonts.css', '../assets/brand/logo.svg', '../assets/brand/icon.svg', '../assets/brand/icon-on-dark.svg', '../assets/brand/favicon.svg',
  '../assets/fonts/Alexandria-arabic.woff2', '../assets/fonts/Alexandria-latin.woff2', '../assets/fonts/IBMPlexSansArabic-400-arabic.woff2', '../assets/fonts/IBMPlexSansArabic-600-arabic.woff2', '../assets/fonts/IBMPlexSansArabic-700-arabic.woff2', '../assets/fonts/IBMPlexSansArabic-400-latin.woff2', '../assets/fonts/IBMPlexSansArabic-700-latin.woff2'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(V).then(function (c) { return Promise.all(SHELL.map(function (u) { return c.add(u).catch(function () { }); })); })); self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); })); })); self.clients.claim(); });
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.indexOf('/api/') >= 0 || u.pathname.indexOf('/admin/') >= 0) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(function (r) { if (r.ok && !r.redirected) { var cp = r.clone(); caches.open(V).then(function (c) { c.put('./', cp); }); } return r; })
      .catch(function () { return caches.match('./'); }));
    return;
  }
  e.respondWith(caches.match(e.request).then(function (hit) {
    return hit || fetch(e.request).then(function (r) { if (r.ok && u.origin === location.origin) { var cp = r.clone(); caches.open(V).then(function (c) { c.put(e.request, cp); }); } return r; });
  }));
});
