/* Garde l'appli rapide et disponible hors connexion.
   - Fichiers versionnés (app.js?v=…, style.css?v=…, Supabase, icônes) : copie locale d'abord, réseau seulement la première fois.
   - Page d'accueil : réseau d'abord (pour voir les mises à jour), copie locale si le réseau traîne plus de 2,5 s. */
const CACHE = 'mon-organisation-v11';
const SB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
const SHELL = ['./', './index.html', './style.css?v=15', './app.js?v=15', './config.js?v=15', './manifest.webmanifest', './icon-192.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).then(() => c.add(SB).catch(() => {}))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const keep = (req, res) => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; };
function cacheFirst(req) {
  return caches.match(req).then((r) => r || fetch(req).then((res) => keep(req, res)));
}
function networkFirst(e) {
  const req = e.request;
  const net = fetch(req, { cache: 'no-cache' }).then((res) => keep(req, res));
  e.waitUntil(net.catch(() => {}));
  const local = () => caches.match(req).then((r) => r || caches.match('./index.html'));
  return new Promise((resolve) => {
    let done = false;
    const give = (r) => { if (!done && r) { done = true; resolve(r); } };
    const t = setTimeout(() => local().then(give), 2500);
    net.then((r) => { clearTimeout(t); give(r); })
      .catch(() => local().then((r) => { clearTimeout(t); if (r) give(r); else if (!done) { done = true; resolve(Response.error()); } }));
  });
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const same = url.origin === location.origin;
  if (!same && url.hostname !== 'cdn.jsdelivr.net') return; // les appels à Supabase passent directement
  const versioned = !same || url.searchParams.has('v') || /\.(png|webmanifest)$/.test(url.pathname);
  e.respondWith(versioned ? cacheFirst(e.request) : networkFirst(e));
});

/* Notifications des rappels */
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: 'Rappel', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Rappel', { body: d.body || '', tag: d.tag, icon: './icon-192.png', badge: './icon-192.png' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow('./');
  }));
});
