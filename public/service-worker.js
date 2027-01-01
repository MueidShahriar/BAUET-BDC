const CACHE_VERSION = 'v509';
const STATIC_CACHE_NAME = `bdc-static-${CACHE_VERSION}`;
const RUNTIME_CACHE_NAME = `bdc-runtime-${CACHE_VERSION}`;
const PRECACHE_URLS = [
  '/assets/js/features/admin/donations.js',
  '/assets/js/features/admin/roles.js',
  '/assets/js/features/admin/members.js',
  '/assets/js/features/admin/member-search.js',
  '/assets/js/features/admin/feedback.js',
  '/assets/js/features/admin/events.js',
  '/assets/js/core/firebase-client.js',
  '/assets/js/features/admin/workspace.js',
  '/assets/js/features/admin/tools.js',
  '/assets/js/features/admin/record-actions.js',
  '/assets/js/features/admin/member-actions.js',
  '/assets/js/features/admin/donation-form.js',
  '/assets/js/features/admin/event-form.js',
  '/assets/js/features/admin/donor-ids.js',
  '/assets/js/features/community/event-feed.js',
  '/assets/js/features/community/contact-scroll.js',
  '/assets/js/features/committee/dashboard.js',
  '/assets/js/features/chat/helpers.js',
  '/assets/js/features/chat/committee.js',
  '/assets/js/features/chat/donors.js',
  '/assets/js/features/chat/knowledge-base.js',
  '/assets/js/features/chat/conversation.js',
  '/assets/js/features/chat/reply-typer.js',
  '/assets/js/core/i18n/en.js',
  '/assets/js/core/i18n/bn.js',
  '/',
  '/pages/search.html',
  '/pages/request-blood.html',
  '/pages/donationGuide.html',
  '/offline.html',
  '/assets/js/pages/offline.js?v=2',
  '/manifest.webmanifest',
  '/image/bauet-bdc-logo.webp',
  '/assets/css/shared/common.css?v=166',
  '/assets/css/layout/home-cards.css?v=1',
  '/assets/css/layout/directory.css?v=1',
  '/assets/css/layout/responsive.css?v=1',
  '/assets/css/layout/home-layout.css?v=1',
  '/assets/css/layout/admin-layout.css?v=1',
  '/assets/css/layout/directory-layout.css?v=1',
  '/assets/css/features/chatbot.css?v=1',
  '/assets/css/pages/home.css?v=25',
  '/assets/css/pages/home-sections.css?v=17',
  '/assets/css/shared/footer.css?v=6',
  '/assets/css/shared/site-navbar.css?v=19',
  '/assets/css/shared/login.css?v=18',
  '/assets/css/pages/join.css?v=20',
  '/assets/css/shared/location-filters.css?v=2',
  '/assets/js/shared/layout/header.js?v=24',
  '/assets/js/features/pwa/pwa-ui.js?v=8',
  '/assets/js/core/i18n/language-ui.js?v=10',
  '/assets/js/core/i18n/language-config.js?v=18',
  '/assets/js/features/community/visitor-tracker.js?v=3',
  '/assets/js/features/donors/donor-gender.mjs',
  '/assets/js/features/donors/duplicate-donors.mjs?v=1',
  '/assets/js/shared/image-compression.js?v=1',
  '/assets/js/features/donors/donor-activity.js?v=3',
  '/assets/js/features/profile/push-notifications.js?v=1',
  '/assets/css/generated/tailwind.css?v=2',
  '/assets/css/shared/card-textures.css?v=9',
  '/assets/css/shared/polish.css?v=8',
  '/assets/css/pages/leaderboard.css?v=3',
  '/image/blood-drop.png',
  '/assets/js/pages/home-preloader.js?v=11',
  '/assets/js/shared/layout/preloader.js?v=14',
  '/assets/js/core/public-records.js?v=8',
  '/assets/js/core/public-records.js?v=9',
  '/assets/js/shared/location-search.mjs',
  '/assets/js/shared/pagination.js?v=2',
  '/assets/js/core/viewport.js?v=3',
  '/assets/js/core/site-status.js?v=1',
  '/assets/js/pages/app.js?v=174',
  '/assets/js/shared/bangladesh-locations.js?v=4',
  '/assets/js/features/auth/join-form.js?v=18',
  '/assets/js/features/admin/admin-toast.js?v=1',
  '/assets/js/features/admin/admin-verification.js?v=1',
  '/assets/js/shared/layout/footer.js?v=9',
  '/assets/js/features/community/feedback.js?v=1',
  '/assets/js/pages/search.js?v=60',
  '/assets/js/pages/join.js?v=44',
  '/assets/js/features/chat/chatbot.js?v=33',
  '/assets/js/features/committee/committee-api.js?v=2',
  '/assets/js/features/committee/committee-data.js?v=4',
  '/assets/js/features/chat/community-chat.js?v=8',
  '/assets/js/features/requests/blood-request-api.js?v=4',
  '/assets/js/features/chat/chat-intents.js?v=2',
  '/assets/js/features/donors/search.js?v=53',
  '/assets/css/pages/request-blood.css?v=8',
  '/assets/js/pages/static-page.js?v=35',
  '/assets/js/pages/blood-request.js?v=11',
  '/assets/css/pages/donationGuide.css?v=3'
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
  const isPrivate = PRIVATE_PAGE.test(url.pathname);
  const key = url.pathname === '/index.html' ? '/' : url.pathname;
  const cached = isPrivate ? Promise.resolve(null) : caches.open(RUNTIME_CACHE_NAME)
    .then(async cache => (await cache.match(key)) || caches.match(key)).catch(() => null);
  const network = fetch(request);
  // Update public shells even if a cached page wins the race. Never replay a form
  // or persist a URL containing a tracking ID, filter or other query data.
  if (!isPrivate && !url.search) {
    event.waitUntil(network.then(response => {
      if (!canCache(response)) return;
      const copy = response.clone();
      return caches.open(RUNTIME_CACHE_NAME).then(cache => storeResponse(cache, request, copy, 90));
    }).catch(() => {}));
  }
  let timeout;
  try {
    const response = await Promise.race([network,
      new Promise(resolve => { timeout = setTimeout(() => resolve(null), 3500); })
    ]);
    if (response && response.status < 500) return response;
    const shell = await cached;
    if (shell) return shell;
    if (response) return response;
    // A slow but working connection should still open the signed-in page.
    // Only an anonymous emergency page is eligible as the final fallback.
    return await Promise.race([network, new Promise(resolve => {
      timeout = setTimeout(() => resolve(caches.match('/offline.html')), 8500);
    })]);
  } catch {
    // Database-backed pages require the online SDK; don't strand users on a
    // perpetual spinner or an unusable form when starting while offline.
    if (['/pages/donationGuide.html', '/pages/about.html', '/offline.html'].includes(key)) {
      const info = await cached;
      if (info) return info;
    }
    return caches.match('/offline.html');
  } finally {
    clearTimeout(timeout);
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

// Refresh only public, non-personalized page shells. Never cache phone lists,
// authenticated APIs, uploads or pending blood requests for background replay.
async function refreshPublicShell() {
  const cache = await caches.open(RUNTIME_CACHE_NAME);
  await Promise.all(['/', '/pages/search.html', '/pages/request-blood.html', '/pages/donationGuide.html', '/offline.html'].map(async path => {
    const response = await fetch(path, { cache: 'no-cache', credentials: 'omit' });
    if (!response.ok) throw new Error('Public refresh failed');
    await storeResponse(cache, path, response, 90);
  }));
  const clients = await self.clients.matchAll({ type: 'window' });
  clients.forEach(client => client.postMessage({ type: 'PUBLIC_SHELL_REFRESHED' }));
}

const PUSH_MESSAGES = {
  login: ['New browser sign-in', 'Open your BAUET BDC profile to review this activity.'],
  reminder: ['Donation reminder', 'Check your BAUET BDC profile for your next donation date.'],
  request: ['Verified blood request', 'A matching request is available. Check its current status in your profile.'],
  release: ['BAUET BDC updated', 'A website update is live. Tap to open the latest version.']
};

self.addEventListener('push', event => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (!Object.hasOwn(PUSH_MESSAGES, payload?.type) || !/^[0-9a-f]{32}$/.test(payload.tag)) return;
  const [title, body] = PUSH_MESSAGES[payload.type];
  const release = payload.type === 'release';
  event.waitUntil(self.registration.showNotification(title, {
    body, icon: '/image/pwa-192.png', tag: release ? 'bdc-release' : 'bdc-' + payload.tag,
    data: { url: release ? '/' : '/pages/profile.html' }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const target = event.notification.data?.url === '/' ? '/' : '/pages/profile.html';
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => new URL(client.url).pathname === target);
    // Use the tap immediately, before a slow update check loses user activation.
    if (existing) await existing.focus();
    else await self.clients.openWindow(target);
    if (target !== '/') return;
    await self.registration.update().catch(() => {});
    if (self.registration.waiting) self.registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    else if (existing) await existing.navigate(target).catch(() => {});
  })());
});

self.addEventListener('sync', event => {
  if (event.tag === 'bdc-refresh-public-shell') event.waitUntil(refreshPublicShell());
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_URLS.map(url => new Request(url, { cache: 'reload' }))))
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data?.type === 'REFRESH_PUBLIC_SHELL') event.waitUntil(refreshPublicShell().catch(() => {}));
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
