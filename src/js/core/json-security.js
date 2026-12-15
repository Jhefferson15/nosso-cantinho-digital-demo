export const DEFAULT_JSON_LIMITS = Object.freeze({
    maxBytes: 256 * 1024,
    maxDepth: 12,
    maxNodes: 5000
});

export const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Calcula o tamanho em bytes UTF-8 de uma string.
 *
 * @param {string} text
 * @returns {number}
 */
export function getUtf8ByteLength(text) {
    if (typeof text !== 'string') return 0;
    if (typeof globalThis.TextEncoder === 'function') {
        return new globalThis.TextEncoder().encode(text).length;
    }
    return text.length * 2;
}

/**
 * Mede a profundidade de aninhamento JSON em O(N) antes de invocar JSON.parse,
 * ignorando colchetes e chaves dentro de strings.
 *
 * @param {string} rawText
 * @param {number} maxDepth
 * @returns {{ ok: boolean, maxObservedDepth: number }}
 */
export function measureJsonNestingDepth(rawText, maxDepth = DEFAULT_JSON_LIMITS.maxDepth) {
    let depth = 0;
    let maxObservedDepth = 0;
    let inString = false;
    let escaped = false;

    for (let i = 0; i < rawText.length; i += 1) {
        const ch = rawText[i];

        if (inString) {
            if (escaped) {
                escaped = false;
            } else if (ch === '\\') {
                escaped = true;
            } else if (ch === '"') {
                inString = false;
            }
            continue;
        }

        if (ch === '"') {
            inString = true;
            continue;
        }

        if (ch === '{' || ch === '[') {
            depth += 1;
            if (depth > maxObservedDepth) {
                maxObservedDepth = depth;
            }
            if (depth > maxDepth) {
                return { ok: false, maxObservedDepth };
            }
        } else if (ch === '}' || ch === ']') {
            if (depth > 0) {
                depth -= 1;
            }
        }
    }

    return { ok: true, maxObservedDepth };
}

/**
 * Inspeciona iterativamente uma estrutura JSON parseada contra limites de nos,
 * profundidade e chaves proibidas de Prototype Pollution.
 *
 * @param {unknown} root
 * @param {{ maxDepth?: number, maxNodes?: number }} [options]
 * @returns {{ ok: boolean, reason?: string, key?: string, nodeCount: number }}
 */
export function inspectJsonStructure(root, options = {}) {
    const maxDepth = Number.isInteger(options.maxDepth) && options.maxDepth > 0
        ? options.maxDepth
        : DEFAULT_JSON_LIMITS.maxDepth;
    const maxNodes = Number.isInteger(options.maxNodes) && options.maxNodes > 0
        ? options.maxNodes
        : DEFAULT_JSON_LIMITS.maxNodes;

    const stack = [{ value: root, depth: 0 }];
    let nodeCount = 0;

    while (stack.length > 0) {
        const { value, depth } = stack.pop();
        nodeCount += 1;

        if (nodeCount > maxNodes) {
            return { ok: false, reason: 'nodes_exceeded', nodeCount };
        }
        if (depth > maxDepth) {
            return { ok: false, reason: 'depth_exceeded', nodeCount };
        }

        if (value === null || typeof value !== 'object') {
            continue;
        }

        if (Array.isArray(value)) {
            for (let i = value.length - 1; i >= 0; i -= 1) {
                stack.push({ value: value[i], depth: depth + 1 });
            }
            continue;
        }

        const keys = Object.getOwnPropertyNames(value);
        for (let i = keys.length - 1; i >= 0; i -= 1) {
            const key = keys[i];
            if (FORBIDDEN_JSON_KEYS.has(key)) {
                return { ok: false, reason: 'forbidden_key', key, nodeCount };
            }
            stack.push({ value: value[key], depth: depth + 1 });
        }
    }

    return { ok: true, nodeCount };
}

/**
 * Faz parsing seguro de texto JSON aplicando limites de tamanho, profundidade,
 * volume de nos e bloqueio de chaves de Prototype Pollution.
 *
 * @param {unknown} rawText
 * @param {{ maxBytes?: number, maxDepth?: number, maxNodes?: number }} [options]
 * @returns {{ ok: boolean, data?: unknown, reason?: string, error?: string }}
 */
export function parseJsonSafe(rawText, options = {}) {
    const maxBytes = Number.isInteger(options.maxBytes) && options.maxBytes > 0
        ? options.maxBytes
        : DEFAULT_JSON_LIMITS.maxBytes;
    const maxDepth = Number.isInteger(options.maxDepth) && options.maxDepth > 0
        ? options.maxDepth
        : DEFAULT_JSON_LIMITS.maxDepth;
    const maxNodes = Number.isInteger(options.maxNodes) && options.maxNodes > 0
        ? options.maxNodes
        : DEFAULT_JSON_LIMITS.maxNodes;

    if (typeof rawText !== 'string' || !rawText.trim()) {
        return { ok: false, reason: 'empty', error: 'O conteudo JSON esta vazio.' };
    }

    if (getUtf8ByteLength(rawText) > maxBytes) {
        return {
            ok: false,
            reason: 'size_exceeded',
            error: `O arquivo JSON excede o limite maximo de ${Math.round(maxBytes / 1024)} KB.`
        };
    }

    const depthProbe = measureJsonNestingDepth(rawText, maxDepth);
    if (!depthProbe.ok) {
        return {
            ok: false,
            reason: 'depth_exceeded',
            error: `A estrutura JSON excede o limite de profundidade permitido (${maxDepth} niveis).`
        };
    }

    let parsed;
    try {
        parsed = JSON.parse(rawText);
    } catch {
        return {
            ok: false,
            reason: 'syntax_error',
            error: 'Erro ao ler o arquivo. Verifique se e um JSON valido.'
        };
    }

    const inspection = inspectJsonStructure(parsed, { maxDepth, maxNodes });
    if (!inspection.ok) {
        if (inspection.reason === 'forbidden_key') {
            return {
                ok: false,
                reason: 'forbidden_key',
                error: 'O arquivo JSON contem propriedades de prototipo nao permitidas.'
            };
        }
        if (inspection.reason === 'nodes_exceeded') {
            return {
                ok: false,
                reason: 'nodes_exceeded',
                error: 'O arquivo JSON contem excesso de registros ou nos estruturais.'
            };
        }
        return {
            ok: false,
            reason: 'depth_exceeded',
            error: `A estrutura JSON excede o limite de profundidade permitido (${maxDepth} niveis).`
        };
    }

    return { ok: true, data: parsed };
}
