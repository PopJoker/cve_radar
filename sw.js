/* CVE Radar Service Worker：快取應用外殼與最近 NVD 查詢結果，支援離線檢視。 */
const CACHE_VERSION = 'cve-radar-v2';
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const DATA_CACHE = `${CACHE_VERSION}-data`;
const SHELL_ASSETS = ['./', './index.html', './radar.css', './tailwind.css', './manus-routes.json'];
const DATA_HOSTS = new Set(['services.nvd.nist.gov', 'api.first.org', 'www.cisa.gov']);
const MAX_DATA_ENTRIES = 60;

function isCacheable(response) {
  // opaque response（例如跨網域字型）status 為 0，但仍是可用的資源。
  return response && (response.ok || response.type === 'opaque');
}

function trimCache(cacheName, maxEntries) {
  return caches
    .open(cacheName)
    .then((cache) =>
      cache.keys().then((keys) => {
        if (keys.length <= maxEntries) return undefined;
        return Promise.all(keys.slice(0, keys.length - maxEntries).map((key) => cache.delete(key)));
      })
    )
    .catch(() => undefined);
}

function putInCache(cacheName, request, response, maxEntries) {
  if (!isCacheable(response)) return;
  const copy = response.clone();
  caches
    .open(cacheName)
    .then((cache) => cache.put(request, copy))
    .then(() => trimCache(cacheName, maxEntries))
    .catch(() => undefined);
}

async function networkFirst(request, cacheName, maxEntries) {
  try {
    const response = await fetch(request);
    putInCache(cacheName, request, response, maxEntries);
    return response;
  } catch (err) {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request);
    if (cached) return cached;
    throw err;
  }
}

function offlineResponse() {
  return new Response('離線中且沒有可用快取', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        // 只清自己的舊版本，不動同 origin 其他應用的 cache。
        Promise.all(
          keys
            .filter((key) => key.startsWith('cve-radar-') && !key.startsWith(CACHE_VERSION))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // NVD／EPSS／KEV 等外部情資：優先連線，離線時回退到最近一次快取結果。
  if (DATA_HOSTS.has(url.hostname)) {
    event.respondWith(networkFirst(request, DATA_CACHE, MAX_DATA_ENTRIES).catch(offlineResponse));
    return;
  }

  // 頁面導覽：優先連線取得最新版本，離線時使用外殼快取。
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) putInCache(SHELL_CACHE, request, response);
          return response;
        })
        .catch(async () => (await caches.match(request)) || (await caches.match('./index.html')) || offlineResponse())
    );
    return;
  }

  // 同源靜態資源：stale-while-revalidate。
  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        const network = fetch(request).then((response) => {
          putInCache(SHELL_CACHE, request, response);
          return response;
        });
        if (cached) {
          network.catch(() => undefined);
          return cached;
        }
        try {
          return await network;
        } catch {
          return offlineResponse();
        }
      })()
    );
    return;
  }

  // 字型等外部資源：先快取，失敗時回退。
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request)
          .then((response) => {
            putInCache(SHELL_CACHE, request, response);
            return response;
          })
          .catch(() => new Response('', { status: 504, statusText: 'Offline' }))
    )
  );
});
