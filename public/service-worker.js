const CACHE_VERSION = 'v389';
const STATIC_CACHE_NAME = `bdc-static-${CACHE_VERSION}`;
const RUNTIME_CACHE_NAME = `bdc-runtime-${CACHE_VERSION}`;
const PRECACHE_URLS = [
  '/',
  '/pages/search.html',
  '/pages/request-blood.html',
  '/pages/donationGuide.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/image/bauet-bdc-logo.webp',
  '/assets/css/common.css?v=154',
  '/assets/css/common.css?v=156',
  '/assets/css/index.css?v=132',
  '/assets/css/admin-dashboard.css?v=83',
  '/assets/css/admin-toast.css?v=1',
  '/assets/css/home.css?v=14',
  '/assets/css/home-sections.css?v=13',
  '/assets/css/footer.css?v=5',
  '/assets/css/site-navbar.css?v=17',
  '/assets/css/login.css?v=4',
  '/assets/js/modules/header.js?v=21',
  '/assets/js/modules/language-ui.js?v=9',
  '/assets/js/modules/language-config.js?v=11',
  '/assets/js/modules/visitor-tracker.js',
  '/assets/js/modules/donor-activity.js',
  '/assets/js/pages/admin-progress.js?v=13',
  '/assets/css/tailwind.css?v=1',
  '/assets/css/card-textures.css?v=4',
  '/assets/css/pdf-report.css?v=1',
  '/assets/css/leaderboard.css?v=3',
  '/image/blood-drop.png',
  '/assets/js/pages/home-preloader.js?v=9',
  '/assets/js/viewport.js',
  '/assets/js/app.js?v=149',
  '/assets/js/modules/admin-toast.js?v=1',
  '/assets/js/modules/pdf-report.js?v=11',
  '/assets/js/modules/footer.js?v=5',
  '/assets/js/modules/feedback.js?v=1',
  '/assets/js/pages/search.js?v=51',
  '/assets/js/modules/chatbot.js?v=20',
  '/assets/js/modules/community-chat.js?v=7',
  '/assets/js/modules/blood-request-api.js?v=2',
  '/assets/js/modules/chat-intents.js?v=1',
  '/assets/js/modules/search.js?v=45',
  '/assets/css/request-blood.css?v=8',
  '/assets/js/pages/static-page.js?v=34',
  '/assets/js/pages/blood-request.js?v=7',
  '/assets/css/donationGuide.css?v=2',
  '/assets/js/pages/scroll-flow.js?v=1'
];

async function cleanupOldCaches() {
  const cacheNames = await caches.keys();
  const validNames = new Set([STATIC_CACHE_NAME, RUNTIME_CACHE_NAME]);
  return Promise.all(
    cacheNames
      .filter((name) => /^(bdc-static-|bdc-runtime-)/.test(name) && !validNames.has(name))
      .map((name) => caches.delete(name))
  );
}

const PRIVATE_PAGE = /^\/pages\/(?:admin(?:-.*)?|profile|donor(?:-card)?|certificate|pdf)\.html$/i;

function canCache(response) {
  return response.ok && !response.redirected &&
    !/\b(?:private|no-store)\b/i.test(response.headers.get('Cache-Control') || '');
}

async function storeResponse(cache, request, response, limit) {
  if (!canCache(response)) return;
  await cache.put(request, response);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map(key => cache.delete(key)));
}

async function navigate(request, url, event) {
  try {
    const response = await fetch(request);
    if (!PRIVATE_PAGE.test(url.pathname) && !url.search && canCache(response)) {
      const copy = response.clone();
      event.waitUntil(caches.open(RUNTIME_CACHE_NAME)
        .then(cache => storeResponse(cache, request, copy, 90)).catch(() => {}));
    }
    return response;
  } catch (_) {
    if (!PRIVATE_PAGE.test(url.pathname)) {
      const cached = await caches.match(url.pathname === '/index.html' ? '/' : url.pathname);
      if (cached) return cached;
    }
    return caches.match('/offline.html');
  }
}

async function loadAsset(request, event, { stable, media }) {
  const cached = await caches.match(request);
  if (cached && stable) return cached;

  const update = fetch(request).then(response => {
    if (canCache(response)) {
      const copy = response.clone();
      event.waitUntil(caches.open(media ? RUNTIME_CACHE_NAME : STATIC_CACHE_NAME)
        .then(cache => storeResponse(cache, request, copy, media ? 90 : 160)).catch(() => {}));
    }
    return response;
  });
  if (!cached) return update;
  event.waitUntil(update.catch(() => {}));
  return cached;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_URLS.map(url => new Request(url, { cache: 'reload' }))))
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(cleanupOldCaches().then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Authorization') || request.headers.has('Range')) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /^\/(api|chat)(?:\/|$)/i.test(url.pathname)) return;
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(navigate(request, url, event));
    return;
  }

  const isMedia = url.pathname.startsWith('/image/') && request.destination === 'image';
  const isCode = url.pathname.startsWith('/assets/') && ['script', 'style', 'font'].includes(request.destination);
  const isManifest = url.pathname === '/manifest.webmanifest' && request.destination === 'manifest';
  if (isMedia || isCode || isManifest) {
    const versioned = /^\?v=\d+$/.test(url.search);
    if (url.search && !versioned) return;
    const stable = isMedia || versioned;
    event.respondWith(loadAsset(request, event, { stable, media: isMedia }).catch(() => Response.error()));
  }
});
