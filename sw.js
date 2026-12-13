/* Anno Javanico — service worker
   Naikkan nomor di VERSION setiap kali Anda mengubah file aplikasi.
   PREFIX unik per aplikasi: service worker ini HANYA menyentuh cache berawalan PREFIX,
   jadi tidak menghapus cache aplikasi lain di domain yang sama. */
const PREFIX = 'anno-javanico-';
const VERSION = PREFIX + 'v3';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION)
      // satu berkas yang gagal/404 tidak lagi menggagalkan seluruh instalasi
      .then(cache => Promise.all(CORE.map(u => cache.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k.startsWith(PREFIX) && k !== VERSION).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

const cacheable = res => res && (res.ok || res.type === 'opaque');
const store = (req, res) => caches.open(VERSION).then(c => c.put(req, res)).catch(() => {});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Halaman: jaringan dulu (selalu versi terbaru), cache saat offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (cacheable(res)) event.waitUntil(store('./index.html', res.clone()));
          return res;
        })
        .catch(() =>
          caches.open(VERSION).then(c => c.match('./index.html').then(r => r || c.match('./')))
        )
    );
    return;
  }

  // Aset lain (termasuk Google Fonts): stale-while-revalidate, hanya di cache milik sendiri.
  const sameOrigin = url.origin === self.location.origin;
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!sameOrigin && !fonts) return;

  event.respondWith(
    caches.open(VERSION).then(cache =>
      cache.match(req).then(cached => {
        const network = fetch(req)
          .then(res => {
            if (cacheable(res)) event.waitUntil(store(req, res.clone()));
            return res;
          })
          .catch(() => cached || Response.error());
        return cached || network;
      })
    )
  );
});
