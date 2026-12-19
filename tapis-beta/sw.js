// PeakRun : mode hors ligne. La page vient du réseau quand il y en a (mises à jour immédiates), sinon de la copie locale.
const V = 'peakrun-11', SHELL = ['./', './index.html', './world3d.js', './three.module.min.js', './icon.png', './fonts/bc-700.woff2', './fonts/bc-800.woff2', './fonts/dm-400.woff2', './fonts/dm-700.woff2'];
const CN = V + ':' + self.registration.scope;
self.addEventListener('install', e => { e.waitUntil(caches.open(CN).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.endsWith(':' + self.registration.scope) && k !== CN).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (u.origin !== location.origin) return; // YouTube, Strava, etc. : jamais en cache
  const net = () => fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CN).then(c => c.put(r, cp)); } return res; });
  // réseau d'abord (3,5 s max), copie locale si pas de réseau
  e.respondWith(new Promise(ok => {
    let done = false; const fb = () => caches.match(r, { ignoreSearch: true }).then(m => { if (!done && m) { done = true; ok(m); } });
    const t = setTimeout(fb, 3500);
    net().then(res => { clearTimeout(t); if (!done) { done = true; ok(res); } }).catch(() => { clearTimeout(t); caches.match(r, { ignoreSearch: true }).then(m => { if (!done) { done = true; ok(m || Response.error()); } }); });
  }));
});
