import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    CACHE_BUCKETS,
    CACHE_STRATEGIES,
    CACHE_VERSION,
    OFFLINE_FALLBACK_FRAGMENT_HTML,
    OFFLINE_MEDIA_FALLBACK_KEYS,
    buildOfflineFallbackDescriptor,
    classifyRequestResource,
    computeEvictionKeys,
    getObsoleteCacheNames,
    isCacheableResponse
} from '../src/js/core/pwa-cache-logic.js';
import {
    SYNC_QUEUE_LIMITS,
    SYNC_STATUS,
    describeSyncAction,
    enqueueSyncOperation,
    isValidSyncQueueList,
    markItemFailed,
    markItemSynced,
    markItemSyncing,
    pruneSyncedItems,
    resetFailedItemsForRetry,
    sanitizeSyncPayload,
    sanitizeSyncQueueItem,
    sanitizeSyncQueueList,
    summarizeSyncQueue
} from '../src/js/core/sync-queue-logic.js';
import {
    PWA_SW_MESSAGES,
    buildConnectivityViewModel,
    formatSyncQueueIndicator,
    formatSyncTimestamp,
    validateSwMessage
} from '../src/js/core/pwa-ui-logic.js';
import { createMemoryStorageDriver } from '../src/js/repositories/storage-repository.js';
import { createAppStateContainer } from '../src/js/services/app-store.js';
import { createBujoService } from '../src/js/services/bujo-service.js';
import { createSyncQueueService } from '../src/js/services/sync-queue-service.js';
import { createPwaManager } from '../src/js/services/pwa-manager.js';
import {
    applyServiceWorkerUpdate,
    checkForServiceWorkerUpdates,
    registerServiceWorker,
    requestCacheStatus
} from '../src/js/services/sw-register.js';
import { initOfflineFallbackPage } from '../src/js/offline-page.js';
import { attachServiceWorker, createServiceWorkerHandlers, urlsToCache } from '../sw.js';
import { createStaticServer } from '../scripts/serve.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

function createMockCacheStorage(initialBuckets = {}) {
    const buckets = new Map();

    function ensureBucket(name) {
        if (!buckets.has(name)) {
            const entries = new Map();
            buckets.set(name, entries);
        }
        const entries = buckets.get(name);
        return {
            addAll: async (urls) => {
                for (const url of urls) {
                    entries.set(url, {
                        ok: true,
                        status: 200,
                        type: 'basic',
                        body: `cached:${url}`,
                        clone() {
                            return { ...this };
                        }
                    });
                }
            },
            match: async (req) => {
                const key = typeof req === 'string' ? req : req.url;
                return entries.get(key) || entries.get(key.replace('https://app.local', '.')) || undefined;
            },
            put: async (req, res) => {
                const key = typeof req === 'string' ? req : req.url;
                entries.set(key, res);
            },
            keys: async () => [...entries.keys()],
            delete: async (key) => entries.delete(key)
        };
    }

    for (const [name, data] of Object.entries(initialBuckets)) {
        const entries = new Map(Object.entries(data));
        buckets.set(name, entries);
    }

    return {
        open: async (name) => ensureBucket(name),
        keys: async () => [...buckets.keys()],
        delete: async (name) => buckets.delete(name),
        match: async (req) => {
            const key = typeof req === 'string' ? req : req.url;
            for (const entries of buckets.values()) {
                if (entries.has(key)) return entries.get(key);
                const rel = key.replace('https://app.local', '.');
                if (entries.has(rel)) return entries.get(rel);
            }
            return undefined;
        },
        _buckets: buckets
    };
}

class MockSwResponse {
    constructor(body, init = {}) {
        this.body = body;
        this.status = init.status ?? 200;
        this.ok = this.status >= 200 && this.status < 300;
        this.type = init.type || 'basic';
        this.headers = new Map(Object.entries(init.headers || {}));
    }
    clone() {
        return new MockSwResponse(this.body, {
            status: this.status,
            type: this.type,
            headers: Object.fromEntries(this.headers.entries())
        });
    }
    async text() {
        return String(this.body ?? '');
    }
}

function createSimpleDom() {
    class El extends EventTarget {
        constructor(tag) {
            super();
            this.tagName = tag.toUpperCase();
            this.attrs = new Map();
            this.dataset = {};
            this.children = [];
            this.childNodes = [];
            this.parentNode = null;
            this.hidden = false;
            this.disabled = false;
            this.style = {};
            this._text = '';
            this.classList = {
                add: (...cls) => {
                    const s = new Set(this.className.split(/\s+/).filter(Boolean));
                    cls.forEach((c) => s.add(c));
                    this.className = [...s].join(' ');
                },
                remove: (...cls) => {
                    const s = new Set(this.className.split(/\s+/).filter(Boolean));
                    cls.forEach((c) => s.delete(c));
                    this.className = [...s].join(' ');
                },
                toggle: (c, force) => {
                    const s = new Set(this.className.split(/\s+/).filter(Boolean));
                    const next = force !== undefined ? Boolean(force) : !s.has(c);
                    if (next) s.add(c);
                    else s.delete(c);
                    this.className = [...s].join(' ');
                    return next;
                },
                contains: (c) => this.className.split(/\s+/).filter(Boolean).includes(c)
            };
        }
        get id() {
            return this.attrs.get('id') || '';
        }
        set id(v) {
            this.setAttribute('id', v);
        }
        get className() {
            return this.attrs.get('class') || '';
        }
        set className(v) {
            this.attrs.set('class', String(v));
        }
        get textContent() {
            if (this.childNodes.length === 0) return this._text;
            return this.childNodes.map((c) => c.textContent || '').join('');
        }
        set textContent(v) {
            this._text = String(v);
            this.childNodes = [];
            this.children = [];
        }
        setAttribute(k, v) {
            this.attrs.set(String(k).toLowerCase(), String(v));
        }
        getAttribute(k) {
            const key = String(k).toLowerCase();
            return this.attrs.has(key) ? this.attrs.get(key) : null;
        }
        hasAttribute(k) {
            return this.attrs.has(String(k).toLowerCase());
        }
        removeAttribute(k) {
            this.attrs.delete(String(k).toLowerCase());
        }
        appendChild(child) {
            child.parentNode = this;
            this.childNodes.push(child);
            this.children.push(child);
            return child;
        }
        replaceChildren(...nodes) {
            this.childNodes = [];
            this.children = [];
            for (const n of nodes) this.appendChild(n);
        }
        focus() {
            doc.activeElement = this;
        }
        click() {
            this.dispatchEvent(new Event('click'));
        }
        querySelectorAll(sel) {
            const out = [];
            const walk = (node) => {
                for (const c of node.children) {
                    if (sel === 'button, [href], input, select, textarea, [tabindex]') {
                        if (c.tagName === 'BUTTON') out.push(c);
                    } else if (sel.startsWith('.') && c.classList?.contains(sel.slice(1))) {
                        out.push(c);
                    }
                    walk(c);
                }
            };
            walk(this);
            return out;
        }
        querySelector(sel) {
            return this.querySelectorAll(sel)[0] || null;
        }
    }

    const byId = new Map();
    const docBus = new EventTarget();
    const doc = {
        activeElement: null,
        body: new El('body'),
        createElement: (tag) => new El(tag),
        createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
        getElementById: (id) => byId.get(id) || null,
        addEventListener: (...args) => docBus.addEventListener(...args),
        removeEventListener: (...args) => docBus.removeEventListener(...args),
        dispatchEvent: (ev) => docBus.dispatchEvent(ev),
        registerId: (id, tag = 'div') => {
            const el = new El(tag);
            el.id = id;
            el.ownerDocument = doc;
            byId.set(id, el);
            return el;
        }
    };
    return { doc, El };
}

function withGlobals(overrides, fn) {
    const saved = new Map();
    for (const [k, v] of Object.entries(overrides)) {
        saved.set(k, Object.getOwnPropertyDescriptor(globalThis, k));
        Object.defineProperty(globalThis, k, { value: v, writable: true, configurable: true });
    }
    const restore = () => {
        for (const [k, desc] of saved.entries()) {
            if (desc) Object.defineProperty(globalThis, k, desc);
            else delete globalThis[k];
        }
    };
    try {
        const res = fn();
        if (res && typeof res.then === 'function') return res.finally(restore);
        restore();
        return res;
    } catch (err) {
        restore();
        throw err;
    }
}

describe('PWA empresarial: cache, Service Worker, fila offline e UI', () => {
    it('classifica recursos por categoria, valida respostas e limpa caches antigos', () => {
        const selfOrigin = 'https://app.local';

        const nav = classifyRequestResource({
            url: 'https://app.local/index.html',
            mode: 'navigate',
            selfOrigin
        });
        assert.equal(nav.category, 'navigation');
        assert.equal(nav.strategy, CACHE_STRATEGIES.NETWORK_FIRST);
        assert.equal(nav.bucket, CACHE_BUCKETS.shell);

        const page = classifyRequestResource({
            url: 'https://app.local/src/pages/plans.html',
            selfOrigin
        });
        assert.equal(page.category, 'page');
        assert.equal(page.strategy, CACHE_STRATEGIES.STALE_WHILE_REVALIDATE);
        assert.equal(page.bucket, CACHE_BUCKETS.pages);

        const code = classifyRequestResource({
            url: 'https://app.local/src/js/app.js',
            destination: 'script',
            selfOrigin
        });
        assert.equal(code.category, 'code');
        assert.equal(code.strategy, CACHE_STRATEGIES.STALE_WHILE_REVALIDATE);

        const media = classifyRequestResource({
            url: 'https://app.local/assets/icons/ui/home.svg',
            destination: 'image',
            selfOrigin
        });
        assert.equal(media.category, 'media');
        assert.equal(media.strategy, CACHE_STRATEGIES.CACHE_FIRST);
        assert.equal(media.bucket, CACHE_BUCKETS.assets);

        const data = classifyRequestResource({
            url: 'https://app.local/api/summary.json',
            accept: 'application/json',
            selfOrigin
        });
        assert.equal(data.category, 'data');
        assert.equal(data.strategy, CACHE_STRATEGIES.NETWORK_FIRST);

        const runtime = classifyRequestResource({
            url: 'https://app.local/outro/recurso',
            selfOrigin
        });
        assert.equal(runtime.category, 'runtime');
        assert.equal(runtime.strategy, CACHE_STRATEGIES.STALE_WHILE_REVALIDATE);

        const external = classifyRequestResource({
            url: 'https://cdn.jsdelivr.net/npm/frappe-charts@1.6.2/dist/frappe-charts.min.iife.js',
            selfOrigin
        });
        assert.equal(external.cacheable, false);
        assert.equal(external.strategy, CACHE_STRATEGIES.NETWORK_ONLY);

        const invalidUrl = classifyRequestResource({ url: 'http://[invalid', selfOrigin: 'invalid' });
        assert.equal(invalidUrl.cacheable, false);

        const postReq = classifyRequestResource({ url: 'https://app.local/src/js/app.js', method: 'POST', selfOrigin });
        assert.equal(postReq.category, 'non-get');
        assert.equal(postReq.cacheable, false);

        assert.equal(isCacheableResponse({ ok: true, status: 200, type: 'basic' }), true);
        assert.equal(isCacheableResponse({ ok: true, status: 200, type: 'default' }), true);
        assert.equal(isCacheableResponse({ ok: true, status: 200, type: 'opaque' }), false);
        assert.equal(isCacheableResponse({ ok: false, status: 500, type: 'basic' }), false);
        assert.equal(isCacheableResponse(null), false);

        const obsolete = getObsoleteCacheNames([
            'nosso-cantinho-demo-v5',
            'ncd-shell-v1',
            CACHE_BUCKETS.shell,
            CACHE_BUCKETS.pages
        ]);
        assert.deepEqual(obsolete, ['nosso-cantinho-demo-v5', 'ncd-shell-v1']);
        assert.deepEqual(getObsoleteCacheNames(null), []);

        assert.deepEqual(computeEvictionKeys(['a', 'b', 'c', 'd'], 2), ['a', 'b']);
        assert.deepEqual(computeEvictionKeys(['a', 'b'], 2), []);
        assert.deepEqual(computeEvictionKeys(null, 2), []);

        assert.equal(buildOfflineFallbackDescriptor('navigation').kind, 'document');
        assert.equal(buildOfflineFallbackDescriptor('page').body, OFFLINE_FALLBACK_FRAGMENT_HTML);
        assert.deepEqual(buildOfflineFallbackDescriptor('media').cacheKeys, OFFLINE_MEDIA_FALLBACK_KEYS);
        assert.equal(JSON.parse(buildOfflineFallbackDescriptor('data').body).offline, true);
        assert.equal(buildOfflineFallbackDescriptor('code').status, 503);
    });

    it('executa ciclo de vida, estrategias de cache, fallback offline, mensagens e sync no sw.js', async () => {
        const cachesApi = createMockCacheStorage({
            'nosso-cantinho-demo-v5': { './': new MockSwResponse('old') }
        });
        const listenerMap = new Map();
        const postedClientMessages = [];
        let skipWaitingCalls = 0;
        let claimCalls = 0;

        const selfObj = {
            location: { origin: 'https://app.local' },
            skipWaiting: () => {
                skipWaitingCalls += 1;
            },
            clients: {
                claim: async () => {
                    claimCalls += 1;
                },
                matchAll: async () => [
                    {
                        postMessage: (msg) => postedClientMessages.push(msg)
                    }
                ]
            },
            addEventListener: (name, fn) => listenerMap.set(name, fn)
        };

        let fetchImpl = async (req) => new MockSwResponse(`net:${req.url}`, { status: 200, type: 'basic' });
        const handlers = attachServiceWorker({
            selfObj,
            cachesApi,
            fetchFn: (req) => fetchImpl(req),
            ResponseCtor: MockSwResponse,
            precacheUrls: ['./', './index.html', './offline.html', './assets/icons/offline-placeholder.svg']
        });

        assert.ok(listenerMap.has('install'));
        assert.ok(listenerMap.has('activate'));

        // Install nao chama skipWaiting automaticamente
        const installWaitPromises = [];
        handlers.onInstall({ waitUntil: (p) => installWaitPromises.push(p) });
        await Promise.all(installWaitPromises);
        assert.equal(skipWaitingCalls, 0);
        const precacheBucket = cachesApi._buckets.get(CACHE_BUCKETS.precache);
        assert.ok(precacheBucket.has('./offline.html'));

        // Activate remove cache antigo e notifica clientes
        const activatePromises = [];
        handlers.onActivate({ waitUntil: (p) => activatePromises.push(p) });
        await Promise.all(activatePromises);
        assert.equal(claimCalls, 1);
        assert.equal(cachesApi._buckets.has('nosso-cantinho-demo-v5'), false);
        assert.equal(postedClientMessages[0].type, PWA_SW_MESSAGES.SW_ACTIVATED);
        assert.equal(postedClientMessages[0].version, CACHE_VERSION);

        // Fetch externo e ignorado (Network-Only)
        let respondedExternal = false;
        handlers.onFetch({
            request: { url: 'https://cdn.jsdelivr.net/npm/frappe-charts@1.6.2/dist/frappe-charts.min.iife.js', method: 'GET' },
            respondWith: () => {
                respondedExternal = true;
            }
        });
        assert.equal(respondedExternal, false);

        // Fetch de pagina HTML (SWR) offline sem cache retorna fallback estruturado
        fetchImpl = async () => {
            throw new Error('Offline');
        };
        let pageResponsePromise;
        handlers.onFetch({
            request: { url: 'https://app.local/src/pages/nova.html', method: 'GET' },
            respondWith: (p) => {
                pageResponsePromise = p;
            },
            waitUntil: () => {}
        });
        const pageFallbackRes = await pageResponsePromise;
        assert.equal(pageFallbackRes.status, 503);
        assert.equal(pageFallbackRes.headers.get('X-Offline-Fallback'), '1');
        assert.equal(await pageFallbackRes.text(), OFFLINE_FALLBACK_FRAGMENT_HTML);

        // Fetch de midia offline sem cache retorna placeholder local precacheado
        let mediaPromise;
        handlers.onFetch({
            request: { url: 'https://app.local/assets/img/ausente.svg', method: 'GET', destination: 'image' },
            respondWith: (p) => {
                mediaPromise = p;
            }
        });
        const mediaFallbackRes = await mediaPromise;
        assert.equal(mediaFallbackRes.status, 200);
        assert.equal(mediaFallbackRes.body, 'cached:./assets/icons/offline-placeholder.svg');

        // Fetch de navegacao offline cai para ./index.html ou ./offline.html em cache
        let navPromise;
        handlers.onFetch({
            request: { url: 'https://app.local/rota-qualquer', method: 'GET', mode: 'navigate' },
            respondWith: (p) => {
                navPromise = p;
            }
        });
        const navRes = await navPromise;
        assert.ok(navRes.body.includes('cached:./'));

        // Se ate shell e precache forem removidos, navegacao offline devolve HTML minimo de emergencia
        cachesApi._buckets.delete(CACHE_BUCKETS.shell);
        cachesApi._buckets.delete(CACHE_BUCKETS.precache);
        let emergencyPromise;
        handlers.onFetch({
            request: { url: 'https://app.local/outra', method: 'GET', mode: 'navigate' },
            respondWith: (p) => {
                emergencyPromise = p;
            }
        });
        const emergencyRes = await emergencyPromise;
        assert.equal(emergencyRes.status, 503);
        assert.equal(emergencyRes.headers.get('X-Offline-Fallback'), '1');

        // Rede online para JSON (Network-First) e pagina SWR revalidando
        fetchImpl = async (req) => new MockSwResponse(`fresh:${req.url}`, { status: 200, type: 'basic' });
        let jsonPromise;
        handlers.onFetch({
            request: { url: 'https://app.local/dados.json', method: 'GET' },
            respondWith: (p) => {
                jsonPromise = p;
            }
        });
        const jsonRes = await jsonPromise;
        assert.equal(await jsonRes.text(), 'fresh:https://app.local/dados.json');

        // SWR hit revalida em background via waitUntil
        const pagesCache = await cachesApi.open(CACHE_BUCKETS.pages);
        await pagesCache.put('https://app.local/src/pages/home.html', new MockSwResponse('stale:home'));
        const bgTasks = [];
        let swrPromise;
        handlers.onFetch({
            request: { url: 'https://app.local/src/pages/home.html', method: 'GET' },
            respondWith: (p) => {
                swrPromise = p;
            },
            waitUntil: (p) => bgTasks.push(p)
        });
        const swrRes = await swrPromise;
        assert.equal(await swrRes.text(), 'stale:home');
        await Promise.all(bgTasks);
        const updatedCached = await pagesCache.match('https://app.local/src/pages/home.html');
        assert.equal(await updatedCached.text(), 'fresh:https://app.local/src/pages/home.html');

        // Mensagens SKIP_WAITING e GET_CACHE_STATUS + evento sync
        handlers.onMessage({ data: { type: 'INVALID_MSG' } });
        handlers.onMessage({ data: { type: PWA_SW_MESSAGES.SKIP_WAITING } });
        assert.equal(skipWaitingCalls, 1);

        const portReplies = [];
        const msgPromises = [];
        handlers.onMessage({
            data: { type: PWA_SW_MESSAGES.GET_CACHE_STATUS },
            ports: [{ postMessage: (d) => portReplies.push(d) }],
            waitUntil: (p) => msgPromises.push(p)
        });
        await Promise.all(msgPromises);
        assert.equal(portReplies[0].type, PWA_SW_MESSAGES.CACHE_STATUS);
        assert.equal(portReplies[0].version, CACHE_VERSION);

        const syncPromises = [];
        handlers.onSync({
            tag: 'ncd-sync-queue',
            waitUntil: (p) => syncPromises.push(p)
        });
        await Promise.all(syncPromises);
        assert.equal(postedClientMessages.at(-1).type, PWA_SW_MESSAGES.SYNC_QUEUE_TRIGGER);

        // Cobertura complementar de createServiceWorkerHandlers sem matchAll e com erro de JSON
        const bareHandlers = createServiceWorkerHandlers({
            selfObj: { location: { origin: 'https://app.local' } },
            cachesApi,
            fetchFn: async () => new MockSwResponse('err', { status: 500, type: 'basic' }),
            ResponseCtor: MockSwResponse
        });
        let errFallback;
        bareHandlers.onFetch({
            request: { url: 'https://app.local/api/fail.json', method: 'GET' },
            respondWith: (p) => {
                errFallback = p;
            }
        });
        const errRes = await errFallback;
        assert.equal(errRes.status, 500);
    });

    it('valida logica pura da fila de sincronizacao, limites e sanitizacao', () => {
        const polluted = JSON.parse('{"text":"ok","__proto__":{"x":1},"constructor":{"y":1},"img":"data:image/png;base64,' + 'A'.repeat(600) + '"}');
        const cleanPayload = sanitizeSyncPayload(polluted);
        assert.equal(Object.hasOwn(cleanPayload, '__proto__'), false);
        assert.equal(cleanPayload.img, '[imagem-local]');
        assert.equal(sanitizeSyncPayload(Number.NaN), null);
        assert.equal(sanitizeSyncPayload({ a: { b: { c: { d: { e: { f: { g: 1 } } } } } } }).a.b.c.d.e.f, null);

        assert.equal(describeSyncAction('plans', 'plans/add'), 'Novo plano criado');
        assert.equal(describeSyncAction('bujo', 'bujo/setMood'), 'Humor do dia atualizado');
        assert.equal(describeSyncAction('bujo', 'bujo/setGratitude'), 'Gratidão do dia atualizada');
        assert.equal(describeSyncAction('bujo', 'custom/op'), 'Alteração local em Bullet Journal');

        assert.equal(sanitizeSyncQueueItem({ id: -1, entity: 'plans', actionType: 'x' }), null);
        assert.equal(sanitizeSyncQueueItem({ id: 1, entity: 'unknown', actionType: 'x' }), null);
        assert.equal(isValidSyncQueueList([{ id: 1, entity: 'plans', actionType: 'plans/add' }]), true);
        assert.equal(isValidSyncQueueList('nao-array'), false);
        assert.equal(sanitizeSyncQueueList([{ id: 1, entity: 'plans', actionType: 'plans/add' }, { id: 1, entity: 'plans', actionType: 'plans/add' }, null]).length, 1);

        let queue = [];
        const add1 = enqueueSyncOperation(queue, { entity: 'plans', actionType: 'plans/add', payload: { text: 'Meta' } }, { id: 10, now: '2026-12-14T10:00:00Z' });
        assert.equal(add1.ok, true);
        queue = add1.queue;

        const badEntity = enqueueSyncOperation(queue, { entity: 'invalid', actionType: 'x' });
        assert.equal(badEntity.ok, false);

        const badAction = enqueueSyncOperation(queue, { entity: 'plans', actionType: '   ' });
        assert.equal(badAction.ok, false);

        queue = markItemSyncing(queue, 10, '2026-12-14T10:01:00Z');
        assert.equal(queue[0].status, SYNC_STATUS.SYNCING);

        queue = markItemFailed(queue, 10, 'Erro temporario', '2026-12-14T10:02:00Z');
        assert.equal(queue[0].status, SYNC_STATUS.FAILED);
        assert.equal(queue[0].attempts, 1);

        queue = resetFailedItemsForRetry(queue, { now: '2026-12-14T10:03:00Z' });
        assert.equal(queue[0].status, SYNC_STATUS.PENDING);

        queue = markItemSynced(queue, 10, '2026-12-14T10:04:00Z');
        assert.equal(queue[0].status, SYNC_STATUS.SYNCED);

        const summary = summarizeSyncQueue(queue);
        assert.deepEqual(summary, { total: 1, pending: 0, syncing: 0, synced: 1, failed: 0, actionable: 0 });
        assert.equal(pruneSyncedItems(queue).length, 0);

        // Limite maxItems compacta sincronizados e rejeita quando cheio de pendentes
        let fullSynced = [];
        for (let i = 1; i <= SYNC_QUEUE_LIMITS.maxItems; i += 1) {
            fullSynced.push({
                id: i,
                entity: 'bujo',
                actionType: 'bujo/addLogEntry',
                status: SYNC_STATUS.SYNCED,
                attempts: 1,
                maxAttempts: 3,
                payload: {}
            });
        }
        const afterPrune = enqueueSyncOperation(fullSynced, { entity: 'plans', actionType: 'plans/add' });
        assert.equal(afterPrune.ok, true);
        assert.equal(afterPrune.queue.length, 1);

        const fullPending = fullSynced.map((item) => ({ ...item, status: SYNC_STATUS.PENDING }));
        const overflow = enqueueSyncOperation(fullPending, { entity: 'plans', actionType: 'plans/add' });
        assert.equal(overflow.ok, false);
    });

    it('enfileira mutacoes offline via appState e executa replay automatico ao voltar online', async () => {
        const storage = createMemoryStorageDriver();
        const winBus = new EventTarget();
        const bgTags = [];
        const navMock = {
            onLine: false,
            serviceWorker: {
                ready: Promise.resolve({
                    sync: {
                        register: async (tag) => {
                            bgTags.push(tag);
                        }
                    }
                })
            }
        };

        let attemptCounter = 0;
        const syncSvc = createSyncQueueService({
            storage,
            navigatorObj: navMock,
            windowObj: winBus,
            nowFn: () => '2026-12-14T12:00:00.000Z',
            transport: async () => {
                attemptCounter += 1;
                if (attemptCounter === 1) {
                    throw new Error('Instabilidade simulada');
                }
                return { ok: true };
            }
        });

        const container = createAppStateContainer({
            storage,
            referenceDate: new Date(2026, 5, 15)
        });
        const bujoSvc = createBujoService(container);

        // Registra mutacoes offline automaticamente
        const unsubscribeMutation = container.onPersistedMutation(({ sliceName, action }) => {
            if (!syncSvc.isOnline()) {
                syncSvc.enqueue({
                    entity: sliceName,
                    actionType: action.type,
                    payload: action
                });
            }
        });

        // Enquanto offline, alteracoes vao para a fila persistente
        const addRes = bujoSvc.addLogEntry('2026-06-15', '• Tarefa', 'Revisar cache offline');
        assert.equal(addRes.ok, true);
        assert.equal(syncSvc.getSummary().pending, 1);

        await Promise.resolve();
        assert.deepEqual(bgTags, ['ncd-sync-queue']);

        // Quando tenta sincronizar offline retorna offline: true
        const offlineFlush = await syncSvc.flush();
        assert.equal(offlineFlush.offline, true);

        // Volta online: primeira tentativa falha, marca item como failed
        navMock.onLine = true;
        winBus.dispatchEvent(new Event('online'));
        await new Promise((r) => setTimeout(r, 10));
        assert.equal(syncSvc.getSummary().failed, 1);

        // Retentativa manual tem sucesso e limpa pendencias
        const retryRes = await syncSvc.flush({ retryFailed: true });
        assert.equal(retryRes.ok, true);
        assert.equal(retryRes.syncedCount, 1);
        assert.equal(syncSvc.getSummary().synced, 1);

        syncSvc.clearSynced();
        assert.equal(syncSvc.getSummary().total, 0);

        // Quando online, enqueue padrao (onlyWhenOffline) pula enfileiramento
        const skipped = syncSvc.enqueue({ entity: 'plans', actionType: 'plans/add', payload: {} });
        assert.equal(skipped.data.skipped, true);

        // Limpa e encerra
        syncSvc.enqueue({ entity: 'plans', actionType: 'plans/add', payload: {} }, { force: true });
        assert.equal(syncSvc.getSummary().pending, 1);
        syncSvc.discardAll();
        assert.equal(syncSvc.getSummary().total, 0);

        unsubscribeMutation();
        syncSvc.dispose();
    });

    it('gerencia prompt de atualizacao do SW, prompt de instalacao, conectividade e modal PWA', async () => {
        const { doc } = createSimpleDom();
        const winBus = new EventTarget();
        winBus.matchMedia = () => ({ matches: false });

        const connectivityPill = doc.registerId('pwa-connectivity-pill');
        const connectivityLabel = doc.registerId('pwa-connectivity-label');
        const syncOpenBtn = doc.registerId('pwa-sync-open-btn', 'button');
        const syncLabel = doc.registerId('pwa-sync-label');
        const installHeaderBtn = doc.registerId('pwa-install-header-btn', 'button');
        const updateBanner = doc.registerId('pwa-update-banner');
        const updateApplyBtn = doc.registerId('pwa-update-apply-btn', 'button');
        const updateDismissBtn = doc.registerId('pwa-update-dismiss-btn', 'button');
        const installBanner = doc.registerId('pwa-install-banner');
        const installConfirmBtn = doc.registerId('pwa-install-confirm-btn', 'button');
        const installDismissBtn = doc.registerId('pwa-install-dismiss-btn', 'button');
        const modalEl = doc.registerId('pwa-status-modal');
        const modalCloseBtn = doc.registerId('pwa-modal-close-btn', 'button');
        const modalConnectivity = doc.registerId('pwa-modal-connectivity');
        const modalSwStatus = doc.registerId('pwa-modal-sw-status');
        const modalInstallStatus = doc.registerId('pwa-modal-install-status');
        const modalSyncBtn = doc.registerId('pwa-modal-sync-btn', 'button');
        const modalClearBtn = doc.registerId('pwa-modal-clear-synced-btn', 'button');
        const modalDiscardBtn = doc.registerId('pwa-modal-discard-btn', 'button');
        const modalCheckBtn = doc.registerId('pwa-modal-check-update-btn', 'button');
        const queueList = doc.registerId('pwa-sync-queue-list', 'ul');
        modalEl.appendChild(modalCloseBtn);
        modalEl.appendChild(modalSyncBtn);
        modalEl.appendChild(modalClearBtn);
        modalEl.appendChild(modalDiscardBtn);
        modalEl.appendChild(modalCheckBtn);

        const storage = createMemoryStorageDriver();
        const swBus = new EventTarget();
        const postedToWaiting = [];
        let updateChecks = 0;
        let reloadCalls = 0;

        const installingWorker = new EventTarget();
        installingWorker.state = 'installing';
        const regBus = new EventTarget();
        regBus.scope = './';
        regBus.waiting = {
            postMessage: (msg) => postedToWaiting.push(msg)
        };
        regBus.installing = installingWorker;
        regBus.update = async () => {
            updateChecks += 1;
            return regBus;
        };

        const navMock = {
            onLine: true,
            serviceWorker: {
                controller: { postMessage: () => {} },
                register: async () => regBus,
                addEventListener: (...args) => swBus.addEventListener(...args),
                removeEventListener: (...args) => swBus.removeEventListener(...args)
            }
        };

        const syncQueue = createSyncQueueService({
            storage,
            navigatorObj: navMock,
            windowObj: winBus,
            nowFn: () => '2026-12-14T12:00:00Z'
        });

        const manager = createPwaManager({
            stateContainer: createAppStateContainer({ storage, referenceDate: new Date(2026, 5, 15) }),
            syncQueue,
            windowObj: winBus,
            navigatorObj: navMock,
            reloadPage: () => {
                reloadCalls += 1;
            }
        });

        const toasts = [];
        const { initPwaUi } = await import('../src/js/components/pwa-ui.js');

        await withGlobals(
            {
                document: doc,
                window: winBus,
                HTMLElement: Object
            },
            async () => {
                manager.start();
                const disposeUi = initPwaUi({
                    manager,
                    doc,
                    notifyToast: (msg, type) => toasts.push({ msg, type }),
                    confirmDialog: async () => true
                });

                try {
                    winBus.dispatchEvent(new Event('load'));
                    await new Promise((r) => setTimeout(r, 10));

                    // Prompt de atualizacao visivel porque registration.waiting ja existia
                    assert.equal(updateBanner.hidden, false);
                    assert.equal(modalSwStatus.textContent, 'Nova versão pronta para aplicar');

                    // Simula beforeinstallprompt
                    const installEvent = new Event('beforeinstallprompt', { cancelable: true });
                    let promptCalled = 0;
                    installEvent.prompt = async () => {
                        promptCalled += 1;
                    };
                    installEvent.userChoice = Promise.resolve({ outcome: 'accepted' });
                    winBus.dispatchEvent(installEvent);
                    assert.equal(installBanner.hidden, false);
                    assert.equal(installHeaderBtn.hidden, false);

                    // Instala via botao do banner
                    installConfirmBtn.click();
                    await new Promise((r) => setTimeout(r, 10));
                    assert.equal(promptCalled, 1);
                    assert.equal(installBanner.hidden, true);
                    assert.equal(modalInstallStatus.textContent, 'Aplicação em execução no modo instalado');

                    // Aplica atualizacao do SW -> envia SKIP_WAITING -> controllerchange dispara reloadPage
                    updateApplyBtn.click();
                    assert.deepEqual(postedToWaiting, [{ type: PWA_SW_MESSAGES.SKIP_WAITING }]);
                    swBus.dispatchEvent(new Event('controllerchange'));
                    assert.equal(reloadCalls, 1);

                    // Fica offline e enfileira operacao
                    navMock.onLine = false;
                    winBus.dispatchEvent(new Event('offline'));
                    assert.equal(connectivityLabel.textContent, 'Offline');
                    assert.equal(connectivityPill.classList.contains('pwa-pill--offline'), true);
                    assert.equal(modalConnectivity.textContent, 'Offline');

                    syncQueue.enqueue({ entity: 'plans', actionType: 'plans/add', payload: { text: 'Item offline' } });
                    assert.equal(syncLabel.textContent, '1 pendente (offline)');

                    // Abre modal e verifica lista
                    syncOpenBtn.click();
                    assert.equal(modalEl.classList.contains('visible'), true);
                    assert.equal(queueList.children.length, 1);

                    // Volta online e sincroniza pelo botao do modal
                    navMock.onLine = true;
                    winBus.dispatchEvent(new Event('online'));
                    await new Promise((r) => setTimeout(r, 10));
                    assert.equal(syncQueue.getSummary().synced, 1);
                    modalClearBtn.click();
                    assert.equal(syncQueue.getSummary().total, 0);

                    // Enfileira novamente e testa sincronizacao manual + descarte com confirmacao
                    syncQueue.enqueue({ entity: 'bujo', actionType: 'bujo/addLogEntry', payload: {} }, { force: true });
                    modalSyncBtn.click();
                    await new Promise((r) => setTimeout(r, 10));
                    assert.equal(syncQueue.getSummary().synced, 1);

                    // Checar atualizacoes
                    modalCheckBtn.click();
                    await new Promise((r) => setTimeout(r, 10));
                    assert.ok(updateChecks >= 1);

                    // Descarta fila com confirmacao
                    modalDiscardBtn.click();
                    await new Promise((r) => setTimeout(r, 10));
                    assert.equal(syncQueue.getSummary().total, 0);

                    // Dismiss de update banner e appinstalled
                    updateDismissBtn.click();
                    installDismissBtn.click();
                    winBus.dispatchEvent(new Event('appinstalled'));
                } finally {
                    disposeUi();
                    manager.dispose();
                    syncQueue.dispose();
                }
            }
        );

        assert.ok(toasts.length >= 2);
    });

    it('cobre pwa-ui-logic, sw-register avancado e pagina offline.html', async () => {
        assert.equal(validateSwMessage(null).valid, false);
        assert.equal(validateSwMessage({ type: 'UNKNOWN' }).valid, false);
        assert.equal(validateSwMessage({ type: PWA_SW_MESSAGES.SW_ACTIVATED, version: 'v6' }).version, 'v6');

        assert.equal(formatSyncQueueIndicator({ pending: 2 }, { online: false }).label, '2 pendentes (offline)');
        assert.equal(formatSyncQueueIndicator({ pending: 1 }, { online: true }).label, '1 pendente (pronta)');
        assert.equal(formatSyncQueueIndicator({ failed: 2 }, { online: true }).status, 'error');
        assert.equal(formatSyncQueueIndicator({ syncing: 1 }, { online: true }).status, 'syncing');
        assert.equal(formatSyncTimestamp(''), '--/-- --:--');
        assert.equal(formatSyncTimestamp('invalida'), '--/-- --:--');
        assert.equal(formatSyncTimestamp('2026-12-14T08:30:00Z'), '14/12 08:30 UTC');

        const vm = buildConnectivityViewModel({
            online: true,
            canInstall: true,
            isStandalone: false,
            swUpdateAvailable: true
        });
        assert.equal(vm.showInstallPrompt, true);
        assert.equal(vm.showUpdatePrompt, true);

        // Testa requestCacheStatus e checkForServiceWorkerUpdates
        assert.equal(applyServiceWorkerUpdate(null), false);
        assert.equal(await checkForServiceWorkerUpdates(null), null);
        assert.equal(await checkForServiceWorkerUpdates({ update: () => Promise.reject(new Error('net')) }), null);
        assert.equal(await requestCacheStatus(null), null);

        class FakeChannel {
            constructor() {
                this.port1 = { onmessage: null, close: () => {} };
                this.port2 = { close: () => {} };
            }
        }
        const channelsCreated = [];
        class RespondingFakeChannel extends FakeChannel {
            constructor() {
                super();
                channelsCreated.push(this);
            }
        }

        const statusRes = await requestCacheStatus(
            {
                active: {
                    postMessage: (_msg, ports) => {
                        assert.equal(ports.length, 1);
                    }
                }
            },
            { timeoutMs: 15, MessageChannelCtor: FakeChannel }
        );
        assert.equal(statusRes, null);

        const validStatusRes = await requestCacheStatus(
            {
                active: {
                    postMessage: () => {
                        const ch = channelsCreated.at(-1);
                        queueMicrotask(() => {
                            ch.port1.onmessage({
                                data: {
                                    type: PWA_SW_MESSAGES.CACHE_STATUS,
                                    version: CACHE_VERSION,
                                    buckets: { [CACHE_BUCKETS.shell]: 12 }
                                }
                            });
                        });
                    }
                }
            },
            { timeoutMs: 50, MessageChannelCtor: RespondingFakeChannel }
        );
        assert.equal(validStatusRes.version, CACHE_VERSION);
        assert.equal(validStatusRes.buckets[CACHE_BUCKETS.shell], 12);

        // Testa registerServiceWorker com updatefound -> installed
        const winBus = new EventTarget();
        const regBus = new EventTarget();
        const installing = new EventTarget();
        installing.state = 'installing';
        regBus.installing = installing;
        let updateEvents = 0;

        const handle = registerServiceWorker({
            windowObj: winBus,
            navigatorObj: {
                serviceWorker: {
                    controller: {},
                    register: async () => regBus
                }
            },
            onUpdateAvailable: () => {
                updateEvents += 1;
            }
        });
        winBus.dispatchEvent(new Event('load'));
        await new Promise((r) => setTimeout(r, 10));
        regBus.dispatchEvent(new Event('updatefound'));
        installing.state = 'installed';
        installing.dispatchEvent(new Event('statechange'));
        assert.equal(updateEvents, 1);
        handle.dispose();

        // Verifica offline.html, icones locais em icons.css e initOfflineFallbackPage
        const iconsCss = fs.readFileSync(path.join(ROOT_DIR, 'src/css/base/icons.css'), 'utf8');
        const iconRefs = [...iconsCss.matchAll(/url\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
        assert.ok(iconRefs.length >= 40);
        for (const relRef of iconRefs) {
            const resolvedIcon = path.resolve(ROOT_DIR, 'src/css/base', relRef);
            assert.equal(fs.existsSync(resolvedIcon), true, `Icone referenciado em icons.css nao existe: ${relRef}`);
        }

        const offlineHtml = fs.readFileSync(path.join(ROOT_DIR, 'offline.html'), 'utf8');
        assert.ok(offlineHtml.includes('id="offline-connection-status"'));
        assert.ok(offlineHtml.includes('id="offline-retry-btn"'));
        assert.equal(/style\s*=/i.test(offlineHtml), false);
        assert.equal(offlineHtml.includes('https://'), false);

        const { doc } = createSimpleDom();
        const statusEl = doc.registerId('offline-connection-status', 'p');
        const retryBtn = doc.registerId('offline-retry-btn', 'button');
        const offlineWin = new EventTarget();
        const navState = { onLine: false };
        let reloads = 0;

        const disposeOffline = initOfflineFallbackPage({
            doc,
            win: offlineWin,
            nav: navState,
            reload: () => {
                reloads += 1;
            }
        });
        assert.ok(statusEl.textContent.includes('Offline'));
        navState.onLine = true;
        offlineWin.dispatchEvent(new Event('online'));
        assert.ok(statusEl.textContent.includes('Conexão restabelecida'));
        retryBtn.click();
        assert.equal(reloads, 1);
        disposeOffline();

        // Verifica servidor servindo /offline.html com HTTP 200 e CSP sem fontes/icones externos
        const server = createStaticServer(ROOT_DIR);
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        try {
            const port = server.address().port;
            const res = await fetch(`http://127.0.0.1:${port}/offline.html`);
            assert.equal(res.status, 200);
            const csp = res.headers.get('content-security-policy') || '';
            assert.ok(csp.includes("style-src 'self'"));
            assert.equal(csp.includes('fonts.googleapis.com'), false);
            assert.equal(csp.includes('cdnjs.cloudflare.com'), false);

            const swRes = await fetch(`http://127.0.0.1:${port}/sw.js`);
            assert.equal(swRes.status, 200);
            assert.equal(swRes.headers.get('cache-control'), 'no-cache');
        } finally {
            server.closeAllConnections?.();
            await new Promise((resolve) => server.close(resolve));
        }

        // Verifica graph.js em modo offline (navigator.onLine === false) sem tentar CDN externa
        const graphDom = createSimpleDom();
        const bujoCard = graphDom.doc.createElement('div');
        bujoCard.className = 'bujo-card';
        const finContainer = graphDom.doc.registerId('finance-chart-container');
        const habContainer = graphDom.doc.registerId('habits-chart-container');
        const headEl = graphDom.doc.createElement('head');
        graphDom.doc.head = headEl;
        graphDom.doc.querySelector = (sel) => {
            if (sel === '#finance-chart-container') return finContainer;
            if (sel === '#habits-chart-container') return habContainer;
            if (sel === '.bujo-card') return bujoCard;
            return null;
        };
        graphDom.doc.querySelectorAll = () => [];

        const { default: initGraphView } = await import('../src/js/bujo/graph.js');
        await withGlobals(
            {
                document: graphDom.doc,
                navigator: { onLine: false }
            },
            async () => {
                const disposeGraph = initGraphView();
                assert.equal(headEl.children.length, 0);
                assert.ok(finContainer.children.length > 0);
                assert.ok(bujoCard.children.some((c) => c.className === 'graph-offline-note'));
                disposeGraph();
            }
        );
    });

    it('cobre casos de borda do Nucleo Critico (app-store, sync-queue, sw-register, pwa-manager e router offline)', async () => {
        // 1. app-store onPersistedMutation: nao-funcao, signal abortado, excecao isolada e cleanup por signal
        const storage = createMemoryStorageDriver();
        const container = createAppStateContainer({ storage, referenceDate: new Date(2026, 5, 15) });
        const bujoSvc = createBujoService(container);

        const noop1 = container.onPersistedMutation('nao-funcao');
        noop1();

        const abortedCtrl = new AbortController();
        abortedCtrl.abort();
        let abortedCalled = false;
        const noop2 = container.onPersistedMutation(() => {
            abortedCalled = true;
        }, { signal: abortedCtrl.signal });
        noop2();

        const activeCtrl = new AbortController();
        let activeCalls = 0;
        container.onPersistedMutation(() => {
            activeCalls += 1;
            throw new Error('Erro isolado no ouvinte');
        }, { signal: activeCtrl.signal });

        bujoSvc.addLogEntry('2026-06-15', '• Tarefa', 'Teste hook');
        assert.equal(abortedCalled, false);
        assert.equal(activeCalls, 1);

        activeCtrl.abort();
        bujoSvc.addLogEntry('2026-06-15', '• Tarefa', 'Apos abort');
        assert.equal(activeCalls, 1);

        // 2. sync-queue-logic bordas de sanitizacao e retentativa
        const sym = Symbol('s');
        const cleaned = sanitizeSyncPayload({
            flag: true,
            empty: null,
            list: [1, 'txt', false],
            fn: () => {},
            sym
        });
        assert.deepEqual(cleaned, { flag: true, empty: null, list: [1, 'txt', false] });
        assert.equal(sanitizeSyncPayload(sym), null);
        assert.equal(describeSyncAction('moments', 'unknown/x'), 'Alteração local em Momentos');

        const exhaustedQueue = [
            { id: 1, entity: 'plans', actionType: 'plans/add', status: SYNC_STATUS.FAILED, attempts: 3, maxAttempts: 3, payload: {} },
            { id: 2, entity: 'plans', actionType: 'plans/add', status: SYNC_STATUS.PENDING, attempts: 0, maxAttempts: 3, payload: {} }
        ];
        assert.equal(resetFailedItemsForRetry(exhaustedQueue, { includeExhausted: false })[0].status, SYNC_STATUS.FAILED);
        assert.equal(resetFailedItemsForRetry(exhaustedQueue, { includeExhausted: true })[0].status, SYNC_STATUS.PENDING);
        assert.equal(markItemFailed(exhaustedQueue, 999, '')[0].status, SYNC_STATUS.FAILED);
        assert.equal(markItemFailed(exhaustedQueue, 2, '')[1].lastError, 'Falha ao sincronizar operação.');
        assert.equal(summarizeSyncQueue(null).total, 0);

        // 3. sync-queue-service bordas: BackgroundSync falhando, QuotaExceeded, flush concorrente e subscribe
        let bgErrCount = 0;
        let failQuota = false;
        const innerStore = createMemoryStorageDriver();
        const flakyDriver = {
            getItem: (k) => innerStore.getItem(k),
            setItem: (k, v) => {
                if (failQuota) {
                    const e = new Error('Quota');
                    e.name = 'QuotaExceededError';
                    throw e;
                }
                innerStore.setItem(k, v);
            }
        };
        const svc = createSyncQueueService({
            storage: flakyDriver,
            navigatorObj: {
                onLine: false,
                serviceWorker: {
                    ready: Promise.resolve({
                        sync: { register: () => Promise.reject(new Error('No sync')) }
                    })
                }
            },
            windowObj: null,
            transport: async () => {
                await new Promise((r) => setTimeout(r, 10));
            },
            onBackgroundSyncError: () => {
                bgErrCount += 1;
            }
        });
        const subCtrl = new AbortController();
        svc.subscribe('invalido')();
        svc.subscribe(() => {}, { signal: abortedCtrl.signal })();
        svc.subscribe(() => {
            throw new Error('Listener error');
        }, { signal: subCtrl.signal });

        assert.equal(svc.enqueue({ entity: 'plans', actionType: 'plans/add', payload: {} }).ok, true);
        await new Promise((r) => setTimeout(r, 10));
        assert.equal(bgErrCount, 1);

        failQuota = true;
        const quotaRes = svc.enqueue({ entity: 'plans', actionType: 'plans/add', payload: {} });
        assert.equal(quotaRes.ok, false);
        failQuota = false;

        svc.setOnlineStatus(true);
        const [f1, f2] = await Promise.all([svc.flush(), svc.flush()]);
        assert.equal(f1.syncedCount, f2.syncedCount);
        subCtrl.abort();
        svc.dispose();

        // 4. sw-register bordas: requestCacheStatus com resposta invalida e excecao + onMessage
        class BadMsgChannel {
            constructor() {
                this.port1 = { onmessage: null, close: () => {} };
                this.port2 = { close: () => {} };
                BadMsgChannel.last = this;
            }
        }
        const badMsgRes = await requestCacheStatus(
            {
                active: {
                    postMessage: () => {
                        queueMicrotask(() => {
                            BadMsgChannel.last.port1.onmessage({ data: { type: 'NOPE' } });
                        });
                    }
                }
            },
            { timeoutMs: 30, MessageChannelCtor: BadMsgChannel }
        );
        assert.equal(badMsgRes, null);

        const throwPostRes = await requestCacheStatus(
            {
                active: {
                    postMessage: () => {
                        throw new Error('Canal fechado');
                    }
                }
            },
            { timeoutMs: 30, MessageChannelCtor: BadMsgChannel }
        );
        assert.equal(throwPostRes, null);

        const swBus = new EventTarget();
        const winForSw = new EventTarget();
        const receivedSwMsgs = [];
        const swHandle = registerServiceWorker({
            windowObj: winForSw,
            navigatorObj: {
                serviceWorker: {
                    controller: {},
                    register: async () => ({ scope: './', waiting: { postMessage: () => {} } }),
                    addEventListener: (...args) => swBus.addEventListener(...args),
                    removeEventListener: (...args) => swBus.removeEventListener(...args)
                }
            },
            onMessage: (m) => receivedSwMsgs.push(m)
        });
        winForSw.dispatchEvent(new Event('load'));
        await new Promise((r) => setTimeout(r, 10));
        swBus.dispatchEvent(Object.assign(new Event('message'), { data: { type: PWA_SW_MESSAGES.SW_ACTIVATED, version: 'v6' } }));
        swBus.dispatchEvent(Object.assign(new Event('message'), { data: { type: 'BAD' } }));
        assert.equal(receivedSwMsgs.length, 1);
        assert.equal(swHandle.applyUpdate(), true);
        await swHandle.checkForUpdates();
        swHandle.dispose();

        // 5. pwa-manager bordas: standalone, start idempotente, triggerInstall dismissed/error/unavailable, onMessage
        const mgrWin = new EventTarget();
        mgrWin.matchMedia = () => {
            throw new Error('Sem matchMedia');
        };
        const mgrSwBus = new EventTarget();
        let mgrFlushTriggers = 0;
        const mgrSyncStub = {
            getStatus: () => ({ online: true, isSyncing: false, lastSyncedAt: null, queue: [], summary: { total: 0, pending: 0, syncing: 0, synced: 0, failed: 0, actionable: 0 } }),
            isOnline: () => true,
            subscribe: () => () => {},
            enqueue: () => {},
            flush: async () => {
                mgrFlushTriggers += 1;
                return { ok: true, syncedCount: 0, failedCount: 0 };
            },
            clearSynced: () => ({ ok: true }),
            discardAll: () => ({ ok: true })
        };
        const mgr = createPwaManager({
            stateContainer: container,
            syncQueue: mgrSyncStub,
            windowObj: mgrWin,
            navigatorObj: {
                standalone: true,
                serviceWorker: {
                    controller: {},
                    register: async () => ({ scope: './' }),
                    addEventListener: (...args) => mgrSwBus.addEventListener(...args),
                    removeEventListener: (...args) => mgrSwBus.removeEventListener(...args)
                }
            }
        });
        assert.equal(mgr.getState().isStandalone, true);
        mgr.subscribe('nao-fn')();
        mgr.subscribe(() => {}, { signal: abortedCtrl.signal })();
        mgr.subscribe(() => {
            throw new Error('UI error');
        });
        mgr.start();
        mgr.start(); // idempotente
        mgrWin.dispatchEvent(new Event('load'));
        await new Promise((r) => setTimeout(r, 10));

        assert.equal((await mgr.triggerInstall()).outcome, 'unavailable');
        assert.equal(mgr.applyUpdate(), false);

        const dismissedEv = new Event('beforeinstallprompt');
        dismissedEv.prompt = async () => {};
        dismissedEv.userChoice = Promise.resolve({ outcome: 'dismissed' });
        mgrWin.dispatchEvent(dismissedEv);
        assert.equal((await mgr.triggerInstall()).outcome, 'dismissed');

        const errEv = new Event('beforeinstallprompt');
        errEv.prompt = async () => {
            throw new Error('Prompt falhou');
        };
        mgrWin.dispatchEvent(errEv);
        assert.equal((await mgr.triggerInstall()).outcome, 'error');

        mgrSwBus.dispatchEvent(Object.assign(new Event('message'), { data: { type: PWA_SW_MESSAGES.SW_ACTIVATED, version: 'v6' } }));
        mgrSwBus.dispatchEvent(Object.assign(new Event('message'), { data: { type: PWA_SW_MESSAGES.SYNC_QUEUE_TRIGGER } }));
        assert.equal(mgr.getState().swVersion, 'v6');
        assert.equal(mgrFlushTriggers, 1);
        mgr.dispose();

        // 6. router.js exibindo fallback quando SW envia X-Offline-Fallback: 1
        const routerDom = createSimpleDom();
        const appEl = routerDom.doc.registerId('app', 'main');
        routerDom.doc.querySelectorAll = () => [];
        const routerWin = new EventTarget();
        routerWin.location = { hash: '#/planos' };
        await withGlobals(
            {
                document: routerDom.doc,
                window: routerWin,
                HTMLElement: routerDom.El,
                Element: routerDom.El,
                Node: routerDom.El,
                Document: Object,
                fetch: async () => ({
                    ok: false,
                    status: 503,
                    headers: new Map([['X-Offline-Fallback', '1']]),
                    text: async () => ''
                })
            },
            async () => {
                const { loadPage } = await import('../src/js/router/router.js');
                await loadPage();
                assert.ok(appEl.textContent.includes('offline'));
            }
        );
    });

    it('calcula shellStatus de forma discreta para todos os estados', () => {
        const okVm = buildConnectivityViewModel({
            online: true,
            queueSummary: { total: 0, pending: 0, failed: 0, syncing: 0, synced: 0 }
        });
        assert.equal(okVm.shellStatus.tone, 'ok');
        assert.equal(okVm.shellStatus.text, 'Salvo neste dispositivo');
        assert.equal(okVm.shellStatus.dotTone, 'neutral');
        assert.equal(okVm.shellStatus.showBadge, false);
        assert.equal(okVm.shellStatus.isException, false);
        assert.equal(okVm.shellStatus.bannerKind, null);

        const pendingVm = buildConnectivityViewModel({
            online: true,
            queueSummary: { total: 2, pending: 2, failed: 0, syncing: 0, synced: 0 }
        });
        assert.equal(pendingVm.shellStatus.tone, 'pending');
        assert.equal(pendingVm.shellStatus.showBadge, true);
        assert.equal(pendingVm.shellStatus.dotTone, 'warning');
        assert.equal(pendingVm.shellStatus.text, '2 alterações pendentes');

        const syncingVm = buildConnectivityViewModel({
            online: true,
            isSyncing: true,
            queueSummary: { total: 1, pending: 0, failed: 0, syncing: 1, synced: 0 }
        });
        assert.equal(syncingVm.shellStatus.tone, 'syncing');
        assert.equal(syncingVm.shellStatus.dotTone, 'info');
        assert.equal(syncingVm.shellStatus.showBadge, false);

        const errorVm = buildConnectivityViewModel({
            online: true,
            queueSummary: { total: 1, pending: 0, failed: 1, syncing: 0, synced: 0 }
        });
        assert.equal(errorVm.shellStatus.tone, 'error');
        assert.equal(errorVm.shellStatus.dotTone, 'danger');
        assert.equal(errorVm.shellStatus.isException, true);
        assert.equal(errorVm.shellStatus.bannerKind, 'error');

        const offlineVm = buildConnectivityViewModel({
            online: false,
            queueSummary: { total: 1, pending: 1, failed: 0, syncing: 0, synced: 0 }
        });
        assert.equal(offlineVm.shellStatus.tone, 'offline');
        assert.equal(offlineVm.shellStatus.isException, true);
        assert.equal(offlineVm.shellStatus.bannerKind, 'offline');
        assert.match(offlineVm.shellStatus.bannerMessage, /Sem conexão/);
    });

    it('M-01: preserva todas as entradas do precache apos navegacoes online acima de maxEntries', async () => {
        const cachesApi = createMockCacheStorage();
        const selfObj = {
            location: { origin: 'https://app.local' },
            clients: { claim: async () => {}, matchAll: async () => [] }
        };

        let online = true;
        const handlers = createServiceWorkerHandlers({
            selfObj,
            cachesApi,
            fetchFn: async (req) => {
                if (!online) {
                    throw new Error('Offline');
                }
                return new MockSwResponse(`net:${req.url}`, { status: 200, type: 'basic' });
            },
            ResponseCtor: MockSwResponse,
            precacheUrls: urlsToCache
        });

        const installTasks = [];
        handlers.onInstall({ waitUntil: (p) => installTasks.push(p) });
        await Promise.all(installTasks);

        const precacheBucket = cachesApi._buckets.get(CACHE_BUCKETS.precache);
        assert.equal(precacheBucket.size, urlsToCache.length);

        // Executa 16 navegacoes online (acima de navigation.maxEntries = 12)
        for (let i = 0; i < 16; i += 1) {
            let respPromise;
            handlers.onFetch({
                request: {
                    url: i === 0 ? 'https://app.local/index.html' : `https://app.local/rota-${i}.html`,
                    method: 'GET',
                    mode: 'navigate'
                },
                respondWith: (p) => {
                    respPromise = p;
                },
                waitUntil: () => {}
            });
            const res = await respPromise;
            assert.equal(res.status, 200);
        }

        // Precache permanece intacto (0 entradas podadas) e shell runtime respeita limite de 12
        assert.equal(precacheBucket.size, urlsToCache.length);
        assert.equal(precacheBucket.has('./offline.html'), true);
        assert.equal(precacheBucket.has('./src/js/app.js'), true);
        assert.equal(cachesApi._buckets.get(CACHE_BUCKETS.shell).size, 12);

        // Offline continua servindo recursos precacheados normalmente
        online = false;
        let appJsPromise;
        handlers.onFetch({
            request: { url: 'https://app.local/src/js/app.js', method: 'GET', destination: 'script' },
            respondWith: (p) => {
                appJsPromise = p;
            },
            waitUntil: () => {}
        });
        const appJsRes = await appJsPromise;
        assert.equal(appJsRes.status, 200);
        assert.equal(appJsRes.body, 'cached:./src/js/app.js');

        let offlineNavPromise;
        handlers.onFetch({
            request: { url: 'https://app.local/nao-visitada', method: 'GET', mode: 'navigate' },
            respondWith: (p) => {
                offlineNavPromise = p;
            }
        });
        const offlineNavRes = await offlineNavPromise;
        assert.equal(offlineNavRes.status, 200);
        assert.ok(offlineNavRes.body.includes('cached:./'));
    });
});
