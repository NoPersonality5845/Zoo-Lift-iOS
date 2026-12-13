// Offline support for the iPhone/browser version (the Android app doesn't use this).
// Serves from the cache right away (works with no signal), then refreshes the cache in
// the background, so a new version shows up the next time the app is opened.
// Bumping VERSION clears old caches; tests/run.mjs fails if files change without a bump.
const VERSION = 'zl-1';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'icon.png', 'apple-touch-icon.png', 'css/app.css',
  'js/app.js', 'js/animals.js', 'js/data.js', 'js/logic.js', 'js/parser.js', 'js/store.js', 'js/ui.js',
  'fonts/fredoka-latin-500-normal.woff2', 'fonts/fredoka-latin-600-normal.woff2', 'fonts/fredoka-latin-700-normal.woff2',
  'fonts/nunito-latin-500-normal.woff2', 'fonts/nunito-latin-600-normal.woff2', 'fonts/nunito-latin-700-normal.woff2',
  'fonts/nunito-latin-800-normal.woff2',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's HTTP cache so a fresh install never stores stale files.
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const fresh = fetch(req, { cache: 'no-cache' })
      .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
      .catch(() => hit);
    if (hit) { e.waitUntil(fresh); return hit; }
    return fresh;
  }));
});
