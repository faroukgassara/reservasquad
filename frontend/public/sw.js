// Bump SHELL_VERSION when offline.html or the precached icon changes.
const SHELL_VERSION = 2;
const SHELL_CACHE = `biblio-squad-shell-v${SHELL_VERSION}`;
// Content-hashed build files and icons; trimmed so old deploys don't pile up.
const ASSET_CACHE = 'biblio-squad-assets';
const ASSET_CACHE_LIMIT = 150;
const KEPT_CACHES = [SHELL_CACHE, ASSET_CACHE];

const OFFLINE_URL = '/offline.html';
const PRECACHE = [OFFLINE_URL, '/icons/icon-192.png'];

// Only the student space (in any locale: /espace, /fr/espace, /ar/espace) is the installable app.
// The worker is registered at "/" because one scope can't cover the three locale prefixes, so it
// leaves every other page (staff app, till, admin) to the network untouched.
const ESPACE_PATH = /^\/(?:(?:en|fr|ar)\/)?espace(?:\/|$)/;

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
        if (!ESPACE_PATH.test(url.pathname)) return;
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
