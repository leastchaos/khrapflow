/* KhrapFlow Service Worker — subpath-safe relative caching for GitHub Pages & local LAN.
   Caches static shell, curriculum JSON, and audio clips; bypasses /api/* and /nightly/*. */

const SHELL_CACHE = 'khrapflow-shell-v28';
const AUDIO_CACHE = 'khrapflow-audio-v15';

const RELATIVE_SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css?v=28',
  './pedagogy.css?v=28',
  './gamify.css?v=28',
  './ai-call-studio.css?v=28',
  './song-studio.css?v=28',
  './firebase-sync.js?v=28',
  './sfx.js?v=28',
  './pedagogy-data.js?v=28',
  './pedagogy.js?v=28',
  './gamify.js?v=28',
  './app.js?v=28',
  './ai-call-studio.js?v=28',
  './song-studio.js?v=28',
  './shower-arcade.css?v=28',
  './game-tile-jam.js?v=28',
  './game-tuktuk-rush.js?v=28',
  './game-suika.js?v=28',
  './shower-arcade.js?v=28',
  './manifest.json',
  './icon.svg',
  './data/curriculum.json',
  './data/songs.json',
];

function resolveScopedUrls(paths) {
  const base = self.registration.scope;
  return paths.map((p) => new URL(p, base).toString());
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(resolveScopedUrls(RELATIVE_SHELL_ASSETS)))
      .catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== AUDIO_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Only handle same-origin requests (never intercept external Gemini REST calls)
  if (url.origin !== self.location.origin) return;

  // Never cache local backend API or rendered nightly streams
  if (url.pathname.includes('/api/') || url.pathname.includes('/nightly/')) {
    return;
  }

  // Cache-first for /audio/* clips (Thai + English + rain_loop.mp3)
  // Skip Range requests (206) when writing to Cache Storage since Cache API requires full 200 responses
  if (url.pathname.includes('/audio/')) {
    const hasRange = request.headers.has('range');
    if (hasRange) {
      return;
    }
    event.respondWith(
      caches.open(AUDIO_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok && response.status === 200) {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      })
    );
    return;
  }

  // Network-first (bypassing stale HTTP disk cache) with cache fallback for app shell & curriculum JSON
  event.respondWith(
    fetch(request, { cache: 'no-cache' })
      .then((response) => {
        if (response && response.ok && response.status === 200) {
          const copy = response.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
