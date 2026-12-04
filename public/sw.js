const CACHE_VERSION = '__TATAGAN_SW_VERSION__';
const SHELL_CACHE = `tatagan-shell-${CACHE_VERSION}`;
const MEDIA_CACHE = 'tatagan-media-v1';
const PRECACHE_URLS = /*__TATAGAN_PRECACHE_MANIFEST__*/ [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/assets/brand/tatagan_logo.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' }))
          )
        )
      )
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
            .filter((key) => key.startsWith('tatagan-shell-') && key !== SHELL_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isCacheableStaticAsset(url) {
  if (url.origin !== self.location.origin) return false;
  const p = url.pathname;
  return (
    p === '/' ||
    p === '/index.html' ||
    p === '/manifest.webmanifest' ||
    p.startsWith('/assets/') ||
    p.startsWith('/fonts/') ||
    p.startsWith('/sounds/') ||
    /\.(js|css|svg|png|jpg|jpeg|webp|ttf|woff2|wav)$/i.test(p)
  );
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (request.headers.has('range')) return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (!url.protocol.startsWith('http')) return;

  // Never intercept Supabase auth/db/realtime or Vercel API requests
  if (
    url.hostname.includes('supabase.co') ||
    url.hostname.endsWith('.supabase.in') ||
    (url.origin === self.location.origin && url.pathname.startsWith('/api/'))
  ) {
    return;
  }

  // Never cache streaming MP4 videos in SW
  if (/\.mp4(\?|$)/i.test(url.pathname)) return;

  // Navigation requests: Network-first with timeout, fallback to cached index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const networkPromise = fetch(request);
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Navigation timeout')), 3500)
          );
          const response = await Promise.race([networkPromise, timeoutPromise]);
          if (response && response.ok && url.origin === self.location.origin) {
            const cache = await caches.open(SHELL_CACHE);
            cache.put('/index.html', response.clone()).catch(() => {});
          }
          return response;
        } catch {
          const cachedIndex =
            (await caches.match('/index.html')) || (await caches.match('/'));
          if (cachedIndex) return cachedIndex;
          return new Response(
            '<!doctype html><html lang="pt-BR"><body style="background:#000;color:#fff;font-family:sans-serif;padding:24px"><h2>Tatagan.sh Off-line</h2><p>Abra o app ao menos uma vez conectado para carregar todos os recursos offline.</p></body></html>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        }
      })()
    );
    return;
  }

  // Same-origin static assets & shell: Cache-first
  if (isCacheableStaticAsset(url)) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;

        const response = await fetch(request);
        if (response && response.ok && response.type === 'basic') {
          const cache = await caches.open(SHELL_CACHE);
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      })()
    );
    return;
  }

  // External exercise thumbnails (CloudFront): Cache-first into MEDIA_CACHE
  if (url.hostname === 'd2l9nsnmtah87f.cloudfront.net') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(MEDIA_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;

        try {
          const response = await fetch(request);
          if (response && (response.ok || response.type === 'opaque')) {
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        } catch {
          return cached || Response.error();
        }
      })()
    );
  }
});
