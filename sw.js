// =============================================================================
// DiJüzdan v1.5.1 — Service Worker (sw.js)
// Uygulama kabuğunu ve statik varlıkları önbelleğe alarak çevrimdışı (uçak,
// metro, zayıf bağlantı) açılmasını sağlar; bağlantı gelince buluta senkronize eder.
// =============================================================================

const CACHE_NAME = 'dijuzdan-v1-4-offline-v1';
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
  './dashboard.js',
  './flow.js',
  './upcoming.js',
  './investments.js',
  './settings.js',
  './quick-add.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch((err) => console.warn('SW önbellekleme uyarısı:', err))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Supabase API ve canlı döviz kuru isteklerini doğrudan ağdan çek
  if (
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('er-api.com') ||
    url.hostname.includes('frankfurter.app')
  ) {
    event.respondWith(fetch(req));
    return;
  }

  // Aynı kaynak (GitHub / Vercel) dosyaları için önce ağ (güncel sürüm), çevrimdışıysa önbellek
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // CDN kaynakları (Tailwind, Lucide, Google Fonts) için önbellek öncelikli ağ yedeği
  event.respondWith(
    caches.match(req).then(
      (cached) =>
        cached ||
        fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => new Response('', { status: 503, statusText: 'Offline' }))
    )
  );
});