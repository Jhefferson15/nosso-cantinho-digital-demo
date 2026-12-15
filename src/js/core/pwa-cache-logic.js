export const CACHE_VERSION = 'v16';
export const CACHE_PREFIX = 'ncd-';
export const LEGACY_CACHE_PREFIX = 'nosso-cantinho-demo-';

export const CACHE_BUCKETS = Object.freeze({
    precache: `${CACHE_PREFIX}precache-${CACHE_VERSION}`,
    shell: `${CACHE_PREFIX}shell-${CACHE_VERSION}`,
    code: `${CACHE_PREFIX}code-${CACHE_VERSION}`,
    pages: `${CACHE_PREFIX}pages-${CACHE_VERSION}`,
    assets: `${CACHE_PREFIX}assets-${CACHE_VERSION}`,
    runtime: `${CACHE_PREFIX}runtime-${CACHE_VERSION}`
});

export const CACHE_STRATEGIES = Object.freeze({
    NETWORK_FIRST: 'network-first',
    STALE_WHILE_REVALIDATE: 'stale-while-revalidate',
    CACHE_FIRST: 'cache-first',
    NETWORK_ONLY: 'network-only'
});

export const RESOURCE_POLICIES = Object.freeze({
    navigation: Object.freeze({
        bucket: CACHE_BUCKETS.shell,
        strategy: CACHE_STRATEGIES.NETWORK_FIRST,
        networkTimeoutMs: 3500,
        maxEntries: 12
    }),
    page: Object.freeze({
        bucket: CACHE_BUCKETS.pages,
        strategy: CACHE_STRATEGIES.STALE_WHILE_REVALIDATE,
        networkTimeoutMs: 0,
        maxEntries: 30
    }),
    code: Object.freeze({
        bucket: CACHE_BUCKETS.code,
        strategy: CACHE_STRATEGIES.STALE_WHILE_REVALIDATE,
        networkTimeoutMs: 0,
        maxEntries: 140
    }),
    media: Object.freeze({
        bucket: CACHE_BUCKETS.assets,
        strategy: CACHE_STRATEGIES.CACHE_FIRST,
        networkTimeoutMs: 0,
        maxEntries: 120
    }),
    data: Object.freeze({
        bucket: CACHE_BUCKETS.runtime,
        strategy: CACHE_STRATEGIES.NETWORK_FIRST,
        networkTimeoutMs: 3000,
        maxEntries: 30
    }),
    runtime: Object.freeze({
        bucket: CACHE_BUCKETS.runtime,
        strategy: CACHE_STRATEGIES.STALE_WHILE_REVALIDATE,
        networkTimeoutMs: 0,
        maxEntries: 40
    }),
    external: Object.freeze({
        bucket: null,
        strategy: CACHE_STRATEGIES.NETWORK_ONLY,
        networkTimeoutMs: 0,
        maxEntries: 0
    }),
    'non-get': Object.freeze({
        bucket: null,
        strategy: CACHE_STRATEGIES.NETWORK_ONLY,
        networkTimeoutMs: 0,
        maxEntries: 0
    })
});

export const OFFLINE_FALLBACK_FRAGMENT_HTML =
    '<div class="card card--centered offline-fallback-card" role="status">' +
    '<h2 class="error-boundary-title">Conteúdo indisponível offline</h2>' +
    '<p class="status-card-message">Esta seção ainda não está salva no cache local. Reconecte-se à internet para carregá-la pela primeira vez.</p>' +
    '<a href="#/" class="btn btn--primary status-card-action" data-link>Voltar para o início</a>' +
    '</div>';

export const OFFLINE_MEDIA_FALLBACK_KEYS = Object.freeze([
    './assets/icons/offline-placeholder.svg',
    './assets/icons/icon.svg'
]);

/**
 * Classifica uma requisicao HTTP por tipo de recurso e retorna a politica de cache aplicavel.
 *
 * @param {{
 *   url: string,
 *   method?: string,
 *   mode?: string,
 *   destination?: string,
 *   accept?: string,
 *   selfOrigin?: string
 * }} input
 */
export function classifyRequestResource(input = {}) {
    const method = String(input.method || 'GET').toUpperCase();
    const mode = String(input.mode || '').toLowerCase();
    const destination = String(input.destination || '').toLowerCase();
    const accept = String(input.accept || '').toLowerCase();
    const selfOrigin = String(input.selfOrigin || '');

    if (method !== 'GET') {
        const policy = RESOURCE_POLICIES['non-get'];
        return {
            cacheable: false,
            category: 'non-get',
            strategy: policy.strategy,
            bucket: policy.bucket,
            networkTimeoutMs: policy.networkTimeoutMs,
            maxEntries: policy.maxEntries,
            pathname: ''
        };
    }

    let parsedUrl;
    try {
        parsedUrl = new URL(String(input.url || ''), selfOrigin || 'pwa://local');
    } catch {
        const policy = RESOURCE_POLICIES.external;
        return {
            cacheable: false,
            category: 'external',
            strategy: policy.strategy,
            bucket: policy.bucket,
            networkTimeoutMs: policy.networkTimeoutMs,
            maxEntries: policy.maxEntries,
            pathname: ''
        };
    }

    if (selfOrigin && parsedUrl.origin !== selfOrigin) {
        const policy = RESOURCE_POLICIES.external;
        return {
            cacheable: false,
            category: 'external',
            strategy: policy.strategy,
            bucket: policy.bucket,
            networkTimeoutMs: policy.networkTimeoutMs,
            maxEntries: policy.maxEntries,
            pathname: parsedUrl.pathname
        };
    }

    const pathname = parsedUrl.pathname.toLowerCase();
    let category = 'runtime';

    if (pathname.includes('/src/pages/') && pathname.endsWith('.html')) {
        category = 'page';
    } else if (
        mode === 'navigate' ||
        destination === 'document' ||
        pathname === '/' ||
        pathname.endsWith('/index.html') ||
        pathname.endsWith('/offline.html') ||
        accept.includes('text/html')
    ) {
        category = 'navigation';
    } else if (
        destination === 'script' ||
        destination === 'style' ||
        destination === 'manifest' ||
        /\.(js|mjs|css)$/.test(pathname) ||
        pathname.endsWith('/manifest.json')
    ) {
        category = 'code';
    } else if (
        destination === 'image' ||
        destination === 'audio' ||
        destination === 'font' ||
        /\.(svg|png|jpe?g|gif|webp|avif|ico|wav|mp3|ogg|woff2?)$/.test(pathname)
    ) {
        category = 'media';
    } else if (pathname.endsWith('.json') || accept.includes('application/json')) {
        category = 'data';
    }

    const policy = RESOURCE_POLICIES[category];
    return {
        cacheable: true,
        category,
        strategy: policy.strategy,
        bucket: policy.bucket,
        networkTimeoutMs: policy.networkTimeoutMs,
        maxEntries: policy.maxEntries,
        pathname: parsedUrl.pathname
    };
}

/**
 * Verifica se uma resposta HTTP e segura e valida para armazenamento em cache same-origin.
 *
 * @param {{ ok?: boolean, status?: number, type?: string }|null|undefined} response
 * @returns {boolean}
 */
export function isCacheableResponse(response) {
    if (!response || response.ok !== true || response.status !== 200) {
        return false;
    }
    if (response.type && response.type !== 'basic' && response.type !== 'default') {
        return false;
    }
    return true;
}

/**
 * Retorna os nomes de caches antigos que devem ser removidos durante a ativacao do SW.
 *
 * @param {Array<string>} existingCacheNames
 * @param {Array<string>} [activeCaches]
 * @returns {Array<string>}
 */
export function getObsoleteCacheNames(existingCacheNames, activeCaches = Object.values(CACHE_BUCKETS)) {
    if (!Array.isArray(existingCacheNames)) {
        return [];
    }
    const activeSet = new Set(activeCaches);
    return existingCacheNames.filter(
        (name) => typeof name === 'string' && !activeSet.has(name)
    );
}

/**
 * Calcula quais chaves excedentes (mais antigas) devem ser removidas para respeitar maxEntries.
 *
 * @param {Array<unknown>} keys
 * @param {number} maxEntries
 * @returns {Array<unknown>}
 */
export function computeEvictionKeys(keys, maxEntries) {
    if (!Array.isArray(keys) || !Number.isInteger(maxEntries) || maxEntries <= 0) {
        return [];
    }
    if (keys.length <= maxEntries) {
        return [];
    }
    return keys.slice(0, keys.length - maxEntries);
}

/**
 * Retorna o descritor de fallback offline por categoria de recurso.
 *
 * @param {string} category
 */
export function buildOfflineFallbackDescriptor(category) {
    const baseHeaders = { 'X-Offline-Fallback': '1' };

    if (category === 'navigation') {
        return {
            kind: 'document',
            status: 503,
            contentType: 'text/html; charset=utf-8',
            cacheKeys: ['./index.html', './offline.html'],
            headers: baseHeaders
        };
    }

    if (category === 'page') {
        return {
            kind: 'fragment',
            status: 503,
            contentType: 'text/html; charset=utf-8',
            body: OFFLINE_FALLBACK_FRAGMENT_HTML,
            headers: baseHeaders
        };
    }

    if (category === 'media') {
        return {
            kind: 'media-cached',
            status: 503,
            contentType: 'text/plain; charset=utf-8',
            cacheKeys: OFFLINE_MEDIA_FALLBACK_KEYS,
            body: 'Mídia indisponível no modo offline.',
            headers: baseHeaders
        };
    }

    if (category === 'data') {
        return {
            kind: 'json',
            status: 503,
            contentType: 'application/json; charset=utf-8',
            body: JSON.stringify({
                ok: false,
                offline: true,
                message: 'Dados indisponíveis no modo offline.'
            }),
            headers: baseHeaders
        };
    }

    return {
        kind: 'text',
        status: 503,
        contentType: 'text/plain; charset=utf-8',
        body: 'Recurso indisponível no modo offline.',
        headers: baseHeaders
    };
}
