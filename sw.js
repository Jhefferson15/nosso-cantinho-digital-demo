import {
    CACHE_BUCKETS,
    CACHE_STRATEGIES,
    CACHE_VERSION,
    buildOfflineFallbackDescriptor,
    classifyRequestResource,
    computeEvictionKeys,
    getObsoleteCacheNames,
    isCacheableResponse
} from './src/js/core/pwa-cache-logic.js';
import { PWA_SW_MESSAGES, validateSwMessage } from './src/js/core/pwa-ui-logic.js';

const SYNC_TAG_QUEUE = 'ncd-sync-queue';
const CACHE_NAME = `nosso-cantinho-demo-${CACHE_VERSION}`;

const urlsToCache = [
    './',
    './index.html',
    './offline.html',
    './manifest.json',
    // CSS
    './src/css/base/tokens.css',
    './src/css/base/fonts.css',
    './src/css/base/global.css',
    './src/css/base/icons.css',
    './src/css/main.css',
    './src/css/components/components.css',
    './src/css/components/dialog.css',
    './src/css/components/feedback.css',
    './src/css/components/pwa.css',
    './src/css/components/layout.css',
    './src/css/components/navigation.css',
    './src/css/components/login.css',
    './src/css/components/gallery.css',
    './src/css/components/journal.css',
    './src/css/components/plans.css',
    './src/css/components/audio.css',
    './src/css/components/tabs.css',
    './src/css/components/home.css',
    './src/css/components/integrations.css',
    './src/css/moments/gallery-view.css',
    './src/css/moments/modal.css',
    './src/css/bujo/dashboard.css',
    './src/css/bujo/log.css',
    './src/css/bujo/future-log.css',
    './src/css/bujo/collections.css',
    './src/css/bujo/habits.css',
    './src/css/bujo/finances.css',
    './src/css/bujo/graph.css',
    // JavaScript principal e modulos
    './src/js/app.js',
    './src/js/offline-page.js',
    './src/js/router/navigation.js',
    './src/js/router/route-utils.js',
    './src/js/router/router.js',
    './src/js/router/routes.js',
    './src/js/repositories/storage-repository.js',
    './src/js/repositories/app-repositories.js',
    './src/js/services/app-store.js',
    './src/js/services/bujo-service.js',
    './src/js/services/demo-seed.js',
    './src/js/services/plans-service.js',
    './src/js/services/pwa-manager.js',
    './src/js/services/sw-register.js',
    './src/js/services/sync-queue-service.js',
    './src/js/core/a11y-logic.js',
    './src/js/core/app-reducer.js',
    './src/js/core/bujo-logic.js',
    './src/js/core/dom-helpers.js',
    './src/js/core/errors.js',
    './src/js/core/json-security.js',
    './src/js/core/lifecycle.js',
    './src/js/core/logger.js',
    './src/js/core/moments-logic.js',
    './src/js/core/plans-logic.js',
    './src/js/core/pwa-cache-logic.js',
    './src/js/core/pwa-ui-logic.js',
    './src/js/core/sanitize-logic.js',
    './src/js/core/store.js',
    './src/js/core/sync-queue-logic.js',
    './src/js/core/ui-feedback-logic.js',
    './src/js/components/art.js',
    './src/js/components/error-boundary.js',
    './src/js/components/feedback.js',
    './src/js/components/home.js',
    './src/js/components/icons.js',
    './src/js/components/modal-a11y.js',
    './src/js/components/pwa-ui.js',
    './src/js/components/ui-shared.js',
    './src/js/components/login.js',
    './src/js/components/gallery.js',
    './src/js/components/media-viewer.js',
    './src/js/components/plans.js',
    './src/js/components/quick-add.js',
    './src/js/components/journal.js',
    './src/js/components/audio.js',
    './src/js/components/integrations.js',
    './src/js/components/tabs.js',
    './src/js/moments/moments.js',
    './src/js/moments/moments-service.js',
    './src/js/moments/gallery-view.js',
    './src/js/moments/modal.js',
    './src/js/bujo/dashboard.js',
    './src/js/bujo/log.js',
    './src/js/bujo/future-log.js',
    './src/js/bujo/collections.js',
    './src/js/bujo/habits.js',
    './src/js/bujo/finances.js',
    './src/js/bujo/graph.js',
    // Paginas HTML
    './src/pages/home.html',
    './src/pages/login.html',
    './src/pages/momentos.html',
    './src/pages/galeria.html',
    './src/pages/plans.html',
    './src/pages/journal.html',
    './src/pages/audios.html',
    './src/pages/integrations.html',
    './src/pages/404.html',
    './src/pages/bujo/dashboard.html',
    './src/pages/bujo/log.html',
    './src/pages/bujo/future-log.html',
    './src/pages/bujo/collections.html',
    './src/pages/bujo/habits.html',
    './src/pages/bujo/finances.html',
    // Fontes locais SIL OFL, texturas, doodles e icones UI SVG
    './assets/fonts/fraunces-roman.woff2',
    './assets/fonts/fraunces-italic.woff2',
    './assets/fonts/caveat.woff2',
    './assets/fonts/fraunces-OFL.txt',
    './assets/fonts/caveat-OFL.txt',
    './assets/img/textura/papel.svg',
    './assets/img/textura/papel-escuro.svg',
    './assets/img/doodles/anel-caneta.svg',
    './assets/img/doodles/coracao-mini.svg',
    './assets/img/doodles/cruz-caneta.svg',
    './assets/img/doodles/estrela4.svg',
    './assets/img/doodles/fita-washi.svg',
    './assets/img/doodles/folhas.svg',
    './assets/img/doodles/lua.svg',
    './assets/img/doodles/onda.svg',
    './assets/img/doodles/ramo-bagas.svg',
    './assets/img/doodles/ramo.svg',
    './assets/img/doodles/seta-curva.svg',
    './assets/img/doodles/sublinhado.svg',
    './assets/icons/icon.svg',
    './assets/icons/offline-placeholder.svg',
    './assets/icons/icon-192x192.png',
    './assets/icons/icon-512x512.png',
    './assets/icons/ui/arrow-down-left.svg',
    './assets/icons/ui/arrow-down.svg',
    './assets/icons/ui/arrow-right.svg',
    './assets/icons/ui/arrow-up-right.svg',
    './assets/icons/ui/arrow-up.svg',
    './assets/icons/ui/bars.svg',
    './assets/icons/ui/book-open.svg',
    './assets/icons/ui/book-stack.svg',
    './assets/icons/ui/brain.svg',
    './assets/icons/ui/brand-mark.svg',
    './assets/icons/ui/bulb.svg',
    './assets/icons/ui/bullet-done.svg',
    './assets/icons/ui/bullet-event.svg',
    './assets/icons/ui/bullet-migrated.svg',
    './assets/icons/ui/bullet-note.svg',
    './assets/icons/ui/bullet-priority.svg',
    './assets/icons/ui/bullet-task.svg',
    './assets/icons/ui/calendar-ahead.svg',
    './assets/icons/ui/calendar.svg',
    './assets/icons/ui/camera-retro.svg',
    './assets/icons/ui/camera.svg',
    './assets/icons/ui/check-circle.svg',
    './assets/icons/ui/check-square.svg',
    './assets/icons/ui/check.svg',
    './assets/icons/ui/chevron-down.svg',
    './assets/icons/ui/chevron-left.svg',
    './assets/icons/ui/chevron-right.svg',
    './assets/icons/ui/chevron-up.svg',
    './assets/icons/ui/circle-check.svg',
    './assets/icons/ui/circle-exclamation.svg',
    './assets/icons/ui/circle-info.svg',
    './assets/icons/ui/circle.svg',
    './assets/icons/ui/clock.svg',
    './assets/icons/ui/clone.svg',
    './assets/icons/ui/cloud.svg',
    './assets/icons/ui/cogs.svg',
    './assets/icons/ui/download.svg',
    './assets/icons/ui/drive.svg',
    './assets/icons/ui/ellipsis-v.svg',
    './assets/icons/ui/error.svg',
    './assets/icons/ui/film.svg',
    './assets/icons/ui/flag.svg',
    './assets/icons/ui/folder.svg',
    './assets/icons/ui/gallery.svg',
    './assets/icons/ui/google-drive.svg',
    './assets/icons/ui/google.svg',
    './assets/icons/ui/heart.svg',
    './assets/icons/ui/heartbeat.svg',
    './assets/icons/ui/home.svg',
    './assets/icons/ui/images.svg',
    './assets/icons/ui/info.svg',
    './assets/icons/ui/integrations.svg',
    './assets/icons/ui/journal.svg',
    './assets/icons/ui/list-check.svg',
    './assets/icons/ui/list-ul.svg',
    './assets/icons/ui/microphone-alt.svg',
    './assets/icons/ui/minus.svg',
    './assets/icons/ui/mobile-install.svg',
    './assets/icons/ui/moments.svg',
    './assets/icons/ui/mood-1.svg',
    './assets/icons/ui/mood-2.svg',
    './assets/icons/ui/mood-3.svg',
    './assets/icons/ui/mood-4.svg',
    './assets/icons/ui/mood-none.svg',
    './assets/icons/ui/more.svg',
    './assets/icons/ui/page-lines.svg',
    './assets/icons/ui/pause.svg',
    './assets/icons/ui/pen.svg',
    './assets/icons/ui/pencil-alt.svg',
    './assets/icons/ui/pencil.svg',
    './assets/icons/ui/photos.svg',
    './assets/icons/ui/plans.svg',
    './assets/icons/ui/play.svg',
    './assets/icons/ui/plus-circle.svg',
    './assets/icons/ui/plus.svg',
    './assets/icons/ui/rotate-ccw.svg',
    './assets/icons/ui/sprout.svg',
    './assets/icons/ui/square.svg',
    './assets/icons/ui/star-4.svg',
    './assets/icons/ui/success.svg',
    './assets/icons/ui/suitcase.svg',
    './assets/icons/ui/sync.svg',
    './assets/icons/ui/table.svg',
    './assets/icons/ui/th.svg',
    './assets/icons/ui/timer.svg',
    './assets/icons/ui/times.svg',
    './assets/icons/ui/trash-alt.svg',
    './assets/icons/ui/trash.svg',
    './assets/icons/ui/triangle-exclamation.svg',
    './assets/icons/ui/undo.svg',
    './assets/icons/ui/upload.svg',
    './assets/icons/ui/user.svg',
    './assets/icons/ui/wallet.svg',
    './assets/icons/ui/warning.svg',
    './assets/icons/ui/wifi-off.svg',
    './assets/icons/ui/wifi.svg',
    './assets/icons/ui/x.svg',
    './assets/img/momentos/momento-1.webp',
    './assets/img/momentos/momento-2.webp',
    './assets/img/momentos/momento-3.webp',
    './assets/img/momentos/momento-4.webp',
    './assets/img/galeria/galeria-1.webp',
    './assets/img/galeria/galeria-2.webp',
    './assets/img/galeria/galeria-3.webp',
    './assets/img/galeria/galeria-4.webp',
    './assets/audio/acorde-manha.wav',
    './assets/audio/brisa-tarde.wav'
];

async function trimCacheEntries(cache, maxEntries) {
    if (!cache || typeof cache.keys !== 'function' || !maxEntries || maxEntries <= 0) {
        return;
    }
    const keys = await cache.keys();
    const obsoleteKeys = computeEvictionKeys(keys, maxEntries);
    await Promise.all(obsoleteKeys.map((key) => cache.delete(key)));
}

async function putInBucket({ cachesApi, bucket, request, response, maxEntries }) {
    if (!bucket || !isCacheableResponse(response)) {
        return;
    }
    const cache = await cachesApi.open(bucket);
    await cache.put(request, response.clone());
    await trimCacheEntries(cache, maxEntries);
}

async function fetchWithOptionalTimeout(fetchFn, request, timeoutMs) {
    if (!timeoutMs || timeoutMs <= 0) {
        return fetchFn(request);
    }

    let timerId = null;
    try {
        return await Promise.race([
            fetchFn(request),
            new Promise((_, reject) => {
                timerId = setTimeout(() => {
                    reject(new Error('Network timeout'));
                }, timeoutMs);
            })
        ]);
    } finally {
        if (timerId !== null) {
            clearTimeout(timerId);
        }
    }
}

async function buildOfflineResponse({ category, cachesApi, ResponseCtor }) {
    const descriptor = buildOfflineFallbackDescriptor(category);

    if (descriptor.kind === 'document' || descriptor.kind === 'media-cached') {
        const shellCache = await cachesApi.open(CACHE_BUCKETS.shell);
        const assetsCache = await cachesApi.open(CACHE_BUCKETS.assets);
        const precache = await cachesApi.open(CACHE_BUCKETS.precache);
        for (const key of descriptor.cacheKeys) {
            const match =
                (await shellCache.match(key)) ||
                (await assetsCache.match(key)) ||
                (await precache.match(key)) ||
                (await cachesApi.match(key));
            if (match) {
                return match;
            }
        }
        const emergencyBody = descriptor.kind === 'document'
            ? '<!DOCTYPE html><html lang="pt-br"><head><meta charset="utf-8"><title>Offline</title></head><body><h1>Sem conexão</h1><p>O aplicativo está operando em modo offline.</p></body></html>'
            : descriptor.body;
        return new ResponseCtor(emergencyBody, {
            status: descriptor.status,
            headers: {
                'Content-Type': descriptor.contentType,
                ...descriptor.headers
            }
        });
    }

    return new ResponseCtor(descriptor.body, {
        status: descriptor.status,
        headers: {
            'Content-Type': descriptor.contentType,
            ...descriptor.headers
        }
    });
}

async function executeCacheStrategy({ event, policy, cachesApi, fetchFn, ResponseCtor }) {
    const { request } = event;
    const bucket = policy.bucket;
    const matchInBucket = async () => {
        const bucketCache = await cachesApi.open(bucket);
        const direct = await bucketCache.match(request);
        if (direct) {
            return direct;
        }
        const precache = await cachesApi.open(CACHE_BUCKETS.precache);
        return (await precache.match(request)) || (await cachesApi.match(request));
    };

    if (policy.strategy === CACHE_STRATEGIES.NETWORK_FIRST) {
        try {
            const networkResponse = await fetchWithOptionalTimeout(fetchFn, request, policy.networkTimeoutMs);
            if (isCacheableResponse(networkResponse)) {
                await putInBucket({
                    cachesApi,
                    bucket,
                    request,
                    response: networkResponse,
                    maxEntries: policy.maxEntries
                });
                return networkResponse;
            }
            const cachedFallback = await matchInBucket();
            if (cachedFallback) {
                return cachedFallback;
            }
            return networkResponse;
        } catch {
            const cached = await matchInBucket();
            if (cached) {
                return cached;
            }
            return buildOfflineResponse({ category: policy.category, cachesApi, ResponseCtor });
        }
    }

    if (policy.strategy === CACHE_STRATEGIES.STALE_WHILE_REVALIDATE) {
        const cached = await matchInBucket();
        const revalidatePromise = fetchFn(request)
            .then(async (networkResponse) => {
                if (isCacheableResponse(networkResponse)) {
                    await putInBucket({
                        cachesApi,
                        bucket,
                        request,
                        response: networkResponse,
                        maxEntries: policy.maxEntries
                    });
                }
                return networkResponse;
            })
            .catch(() => null);

        if (cached) {
            if (typeof event.waitUntil === 'function') {
                event.waitUntil(revalidatePromise);
            }
            return cached;
        }

        const fresh = await revalidatePromise;
        if (fresh) {
            return fresh;
        }
        return buildOfflineResponse({ category: policy.category, cachesApi, ResponseCtor });
    }

    // CACHE_FIRST (midia e ativos estaticos)
    const cached = await matchInBucket();
    if (cached) {
        return cached;
    }

    try {
        const networkResponse = await fetchFn(request);
        await putInBucket({
            cachesApi,
            bucket,
            request,
            response: networkResponse,
            maxEntries: policy.maxEntries
        });
        return networkResponse;
    } catch {
        return buildOfflineResponse({ category: policy.category, cachesApi, ResponseCtor });
    }
}

async function notifyWindowClients(selfObj, message) {
    if (!selfObj?.clients || typeof selfObj.clients.matchAll !== 'function') {
        return;
    }
    const clientList = await selfObj.clients.matchAll({
        type: 'window',
        includeUncontrolled: true
    });
    for (const client of clientList) {
        client.postMessage(message);
    }
}

export function createServiceWorkerHandlers({
    selfObj,
    cachesApi,
    fetchFn,
    ResponseCtor = globalThis.Response,
    precacheUrls = urlsToCache
}) {
    function onInstall(event) {
        // Nao chama skipWaiting() automaticamente para permitir prompt de atualizacao ao usuario.
        event.waitUntil(
            cachesApi.open(CACHE_BUCKETS.precache).then((cache) => cache.addAll(precacheUrls))
        );
    }

    function onActivate(event) {
        event.waitUntil(
            cachesApi
                .keys()
                .then((cacheNames) => {
                    const obsolete = getObsoleteCacheNames(cacheNames);
                    return Promise.all(obsolete.map((name) => cachesApi.delete(name)));
                })
                .then(() => selfObj.clients?.claim?.())
                .then(() =>
                    notifyWindowClients(selfObj, {
                        type: PWA_SW_MESSAGES.SW_ACTIVATED,
                        version: CACHE_VERSION
                    })
                )
        );
    }

    function onFetch(event) {
        const request = event?.request;
        if (!request) return;

        const policy = classifyRequestResource({
            url: request.url,
            method: request.method,
            mode: request.mode,
            destination: request.destination,
            accept: request.headers?.get?.('accept') || '',
            selfOrigin: selfObj.location?.origin || ''
        });

        if (!policy.cacheable || policy.strategy === CACHE_STRATEGIES.NETWORK_ONLY) {
            return;
        }

        event.respondWith(
            executeCacheStrategy({
                event,
                policy,
                cachesApi,
                fetchFn,
                ResponseCtor
            })
        );
    }

    function onMessage(event) {
        const parsed = validateSwMessage(event?.data);
        if (!parsed.valid) {
            return;
        }

        if (parsed.type === PWA_SW_MESSAGES.SKIP_WAITING) {
            selfObj.skipWaiting?.();
            return;
        }

        if (parsed.type === PWA_SW_MESSAGES.GET_CACHE_STATUS) {
            const replyTarget = event.ports?.[0] || event.source;
            if (!replyTarget || typeof replyTarget.postMessage !== 'function') {
                return;
            }
            const statusPromise = cachesApi
                .keys()
                .then(async (names) => {
                    const buckets = {};
                    for (const name of names) {
                        const cache = await cachesApi.open(name);
                        const keys = await cache.keys();
                        buckets[name] = keys.length;
                    }
                    replyTarget.postMessage({
                        type: PWA_SW_MESSAGES.CACHE_STATUS,
                        version: CACHE_VERSION,
                        buckets
                    });
                });

            if (typeof event.waitUntil === 'function') {
                event.waitUntil(statusPromise);
            }
        }
    }

    function onSync(event) {
        if (event?.tag === SYNC_TAG_QUEUE) {
            event.waitUntil(
                notifyWindowClients(selfObj, {
                    type: PWA_SW_MESSAGES.SYNC_QUEUE_TRIGGER,
                    tag: SYNC_TAG_QUEUE
                })
            );
        }
    }

    return {
        onInstall,
        onActivate,
        onFetch,
        onMessage,
        onSync
    };
}

export function attachServiceWorker(env) {
    const handlers = createServiceWorkerHandlers(env);
    env.selfObj.addEventListener('install', handlers.onInstall);
    env.selfObj.addEventListener('activate', handlers.onActivate);
    env.selfObj.addEventListener('fetch', handlers.onFetch);
    env.selfObj.addEventListener('message', handlers.onMessage);
    env.selfObj.addEventListener('sync', handlers.onSync);
    return handlers;
}

export { CACHE_NAME, urlsToCache };

if (
    typeof self !== 'undefined' &&
    typeof self.addEventListener === 'function' &&
    typeof caches !== 'undefined'
) {
    attachServiceWorker({
        selfObj: self,
        cachesApi: caches,
        fetchFn: fetch,
        ResponseCtor: Response
    });
}
