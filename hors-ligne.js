/* Téléphone seulement : le réseau d'abord, la dernière version gardée quand il manque. */
const NOM = 'guitare-1', BASE = ['./', 'style.css', 'appli.webmanifest', 'icone.svg', ...['app', 'base', 'batterie', 'caler', 'fichiers', 'fusion', 'guitare', 'lecteurs', 'programme', 'son', 'synchro', 'tablature'].map(n => 'js/' + n + '.js'), ...['barlow-condensed-latin-600', 'barlow-latin-400', 'barlow-latin-600'].map(n => 'polices/' + n + '-normal.woff2')];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NOM).then(c => c.addAll(BASE))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('guitare-') && n !== NOM).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok && !u.pathname.includes('/vendor/')) { const d = r.clone(); e.waitUntil(caches.open(NOM).then(c => c.put(u.origin + u.pathname, d))); } return r; }).catch(async x => { const r = await caches.match(u.origin + u.pathname); if (r) return r; throw x; }));
});
