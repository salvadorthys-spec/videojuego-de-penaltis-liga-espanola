// PARADA · funciona sin conexión: guarda el juego en el dispositivo
const V = 'parada-mgr11';
const CORE = ['./', 'index.html', 'style.css?v=mgr11', 'data.js?v=mgr11', 'art.js?v=mgr11', 'season.js?v=mgr11', 'game.js?v=mgr11', 'controles.js?v=mgr11', 'partido.js?v=mgr11', 'cuenta.js?v=mgr11', 'torneo.js?v=mgr11', 'mgr-db.js?v=mgr11', 'mgr-core.js?v=mgr11', 'mgr-ui.js?v=mgr11', 'ranked.js?v=mgr11', 'nube.js?v=mgr11', 'app.js?v=mgr11', 'online.js?v=mgr11', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js'];
const CDN = /^https:\/\/(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => { })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url), same = u.origin === location.origin;
  if (!same && !CDN.test(r.url)) return; // Firebase, servidores online…: siempre por la red
  if (r.mode === 'navigate' || (same && /index\.html$|\/$/.test(u.pathname))) { // la página: primero la red (para tener lo último), si no hay conexión la guardada
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); return res; }).catch(() => caches.match(r).then(x => x || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(r).then(x => x || fetch(r).then(res => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })));
});
