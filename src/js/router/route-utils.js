const UNSAFE_HASH_PROBE_REGEX = /^(javascript|vbscript|data|file|blob|filesystem):|^\/\/|^\/\\|^\\/i;
const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F-\u009F]/;

/**
 * Normaliza o hash da URL para uma chave de rota consistente no formato "#/..."
 * Compativel com hospedagem em raiz ou subdiretorio (ex.: GitHub Pages).
 *
 * @param {string} rawHash
 * @returns {string}
 */
export function normalizeHashPath(rawHash) {
    if (!rawHash || typeof rawHash !== 'string') {
        return '#/';
    }

    const trimmed = rawHash.trim();
    if (!trimmed || trimmed === '#' || trimmed === '/' || trimmed === '#/') {
        return '#/';
    }

    if (CONTROL_CHARS_REGEX.test(trimmed) || UNSAFE_HASH_PROBE_REGEX.test(trimmed)) {
        return '#/';
    }

    const withoutQuery = trimmed.split('?')[0];
    let normalized = withoutQuery;

    if (!normalized.startsWith('#')) {
        normalized = normalized.startsWith('/') ? `#${normalized}` : `#/${normalized}`;
    } else if (normalized.length > 1 && normalized[1] !== '/') {
        normalized = `#/${normalized.slice(1)}`;
    }

    if (normalized.length > 2 && normalized.endsWith('/')) {
        normalized = normalized.slice(0, -1);
    }

    return normalized || '#/';
}

/**
 * Resolve um hash para a rota correspondente no mapa de rotas.
 *
 * @param {string} rawHash
 * @param {Record<string, object>} routesMap
 * @returns {{ path: string, route: object, isNotFound: boolean }}
 */
export function resolveRoute(rawHash, routesMap) {
    const path = normalizeHashPath(rawHash);
    if (routesMap && Object.prototype.hasOwnProperty.call(routesMap, path)) {
        return {
            path,
            route: routesMap[path],
            isNotFound: false
        };
    }

    return {
        path,
        route: routesMap?.['404'] || null,
        isNotFound: true
    };
}
