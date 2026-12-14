// =============================================================================
// DiJüzdan v1.6.1 — Service Worker (sw.js)
// Uygulama kabuğunu ve statik varlıkları önbelleğe alarak çevrimdışı (uçak,
// metro, zayıf bağlantı) açılmasını sağlar; bağlantı gelince buluta senkronize eder.
// =============================================================================

const CACHE_NAME = 'dijuzdan-v1-6-1-offline-v1';
const STATIC_ASSETS = [
  './',
  './index.html',
  './style.css',
  './config.js',
  './core.js',
  './cards.js',
  './feedback.js',
  './help.js',
  './ics-export.js',
  './goals.js',
  './subscriptions.js',
  './loans.js',
  './dashboard.js',
  './flow.js',
  './upcoming.js',
  './investments.js',
  './settings.js',
  './quick-add.js'
];

const CDN_HOSTS = [
  'unpkg.com',
  'cdn.jsdelivr.net',
  'cdn.tailwindcss.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

function isCacheableCDNRequest(urlObj) {
  return CDN_HOSTS.some((host) => urlObj.hostname === host || urlObj.hostname.endsWith(`.${host}`));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Supabase API / Auth isteklerine dokunma; canlı ağdan çalışsın
  if (url.hostname.includes('supabase.co')) return;

  // Dış CDN (Lucide ikonları, Tailwind, fontlar, OCR): stale-while-revalidate + cache fallback
  if (url.origin !== self.location.origin) {
    if (!isCacheableCDNRequest(url)) return;

    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && (res.status === 200 || res.type === 'opaque')) {
              cache.put(request, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }

        const networkRes = await networkPromise;
        if (networkRes) return networkRes;

        return new Response('', { status: 503, statusText: 'Offline' });
      })
    );
    return;
  }

  // Sayfa gezintilerinde çevrimdışı fallback olarak index.html sun
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedIndex = await caches.match('./index.html');
        return cachedIndex || caches.match('./');
      })
    );
    return;
  }

  // Yerel uygulama dosyaları: cache-first + arka planda güncelleme
  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => cached);

      return cached || fetchPromise;
    })
  );
});
