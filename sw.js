// sw.js — service worker for Sam's 2027.
// It caches the whole app (HTML, CSS, JS, manifest, icons) so the app opens offline.
// When you publish an update: bump CACHE_NAME here (v1 -> v2 -> ...).
// On install the new cache is filled and takes over at once (skipWaiting + clients.claim),
// so the new version loads silently the next time the app is opened.

const CACHE_NAME = 'sams-2027-v30';

const APP_FILES = [
  './',
  './index.html',
  './styles.css',
  './fonts/outfit-latin.woff2',
  './fonts/outfit-latin-ext.woff2',
  './manifest.webmanifest',
  './app.js',
  './dates.js',
  './store.js',
  './ui.js',
  './install.js',
  './wheel.js',
  './wheel-anim.js',
  './goals.js',
  './setup.js',
  './tasks.js',
  './habits.js',
  './notes.js',
  './food.js',
  './settings.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

// Fill the cache with every app file, then take over right away.
// cache: 'reload' skips the browser HTTP cache (GitHub Pages keeps files
// for 10 minutes), so a new cache never fills with old files.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_FILES.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

// Delete old caches and start controlling open pages.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Cache first: serve app files from the cache. Network only when a file is not cached yet.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(request, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response.ok) cache.put(request, response.clone());
            return response;
          })
          .catch(() => cache.match('./index.html'));
      })
    )
  );
});
