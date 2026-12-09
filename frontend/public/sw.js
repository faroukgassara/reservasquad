// Bump SHELL_VERSION when offline.html or the precached icon changes.
const SHELL_VERSION = 4;
const SHELL_CACHE = `biblio-squad-shell-v${SHELL_VERSION}`;
// Content-hashed build files and icons; trimmed so old deploys don't pile up.
const ASSET_CACHE = 'biblio-squad-assets';
const ASSET_CACHE_LIMIT = 150;
const KEPT_CACHES = [SHELL_CACHE, ASSET_CACHE];

const OFFLINE_URL = '/offline.html';
const PRECACHE = [OFFLINE_URL, '/icons/icon-192.png'];

// The whole site is the installable app: every page (staff, till, admin, student space) is
// served from the network, with the offline page as the fallback when there is none.

// Shown when even the cached offline page is missing (precache failed or was evicted).
const OFFLINE_FALLBACK_HTML =
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Biblio Squad</title><body style="font-family:system-ui,sans-serif;padding:2rem;text-align:center">' +
    '<h1>Biblio Squad</h1><p>Offline / Hors ligne / غير متصل</p></body>';

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE)));
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter((key) => !KEPT_CACHES.includes(key)).map((key) => caches.delete(key))))
            .then(() => self.clients.claim()),
    );
});

async function offlineResponse() {
    const cached = await caches.match(OFFLINE_URL);
    return (
        cached ||
        new Response(OFFLINE_FALLBACK_HTML, {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
        })
    );
}

/** Drops the oldest entries (Cache Storage keeps insertion order) once over the limit. */
async function trimAssetCache() {
    const cache = await caches.open(ASSET_CACHE);
    const keys = await cache.keys();
    const excess = keys.length - ASSET_CACHE_LIMIT;
    for (let i = 0; i < excess; i += 1) {
        await cache.delete(keys[i]);
    }
}

async function putAsset(request, response) {
    if (!response.ok) return;
    const cache = await caches.open(ASSET_CACHE);
    await cache.put(request, response);
    await trimAssetCache();
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    // Authenticated data and auth flows are never cached.
    if (url.pathname.startsWith('/api/')) return;

    if (request.mode === 'navigate') {
        event.respondWith(fetch(request).catch(() => offlineResponse()));
        return;
    }

    // Build files are content-hashed: a cached copy is always the right one.
    if (url.pathname.startsWith('/_next/static/')) {
        event.respondWith(
            caches.match(request).then(
                (cached) =>
                    cached ||
                    fetch(request).then((response) => {
                        event.waitUntil(putAsset(request, response.clone()));
                        return response;
                    }),
            ),
        );
        return;
    }

    // Icons keep the same URL when redesigned: serve the cached copy, refresh it in the background.
    if (url.pathname.startsWith('/icons/')) {
        event.respondWith(
            caches.match(request).then((cached) => {
                const network = fetch(request)
                    .then((response) => {
                        event.waitUntil(putAsset(request, response.clone()));
                        return response;
                    })
                    .catch(() => cached);
                return cached || network;
            }),
        );
    }
});

// ---- Web Push: shown even when the app is closed (the browser wakes this worker). ----

/** Only same-site paths may be opened from a notification. */
function safeTargetUrl(value) {
    try {
        const url = new URL(typeof value === 'string' && value ? value : '/', self.location.origin);
        return url.origin === self.location.origin ? url.href : self.location.origin + '/';
    } catch {
        return self.location.origin + '/';
    }
}

self.addEventListener('push', (event) => {
    let payload = {};
    try {
        payload = event.data ? event.data.json() : {};
    } catch {
        payload = { body: event.data ? event.data.text() : '' };
    }
    const title = typeof payload.title === 'string' && payload.title ? payload.title : 'Biblio Squad';
    event.waitUntil(
        self.registration.showNotification(title, {
            body: typeof payload.body === 'string' ? payload.body : '',
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-192.png',
            tag: typeof payload.tag === 'string' ? payload.tag : undefined,
            data: { url: safeTargetUrl(payload.url) },
        }),
    );
});

// Tapping the notification focuses an open app window (navigating it) or opens a new one.
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const target = safeTargetUrl(event.notification.data && event.notification.data.url);
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
            for (const client of windows) {
                if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
                    return client.focus().then((focused) => (focused && 'navigate' in focused ? focused.navigate(target) : focused));
                }
            }
            return self.clients.openWindow(target);
        }),
    );
});
