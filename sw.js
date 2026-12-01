// RoomMe service worker: lets the app open without a connection and install to the home screen.
//
// Rules:
//  • Only this site's own files (pages, styles, scripts, icons) are saved for offline use.
//  • Nothing from /api is ever saved: messages, payments and profiles always come fresh
//    from the server, and never sit on the phone.
//  • Always tries the network first, so you see updates right away; the saved copy is only
//    used when there's no connection.
const CACHE = 'roomme-v1';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg', '/img/icons/icon-192.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;      // maps, photos, the API server: leave alone
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/uploads') || url.pathname.startsWith('/socket.io')) return;

  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then(hit => hit || (req.mode === 'navigate' ? caches.match('/') : Response.error())))
  );
});
