import { AppError, ERROR_CODES, failResult, normalizeError, okResult } from '../core/errors.js';
import {
    getUtf8ByteLength,
    inspectJsonStructure,
    measureJsonNestingDepth,
    parseJsonSafe
} from '../core/json-security.js';
import { deepClone } from '../core/store.js';

export const STORAGE_JSON_LIMITS = Object.freeze({
    maxBytes: 3.5 * 1024 * 1024,
    maxDepth: 20,
    maxNodes: 20000
});

/**
 * @typedef {Object} StorageDriver
 * @property {(key: string) => string|null} getItem
 * @property {(key: string, value: string) => void} setItem
 * @property {(key: string) => void} [removeItem]
 */

/**
 * Cria um driver de persistencia em memoria para testes ou ambiente sem localStorage.
 *
 * @param {Record<string, unknown>} [initialEntries]
 * @returns {StorageDriver}
 */
export function createMemoryStorageDriver(initialEntries = {}) {
    const store = new Map();
    for (const [key, value] of Object.entries(initialEntries)) {
        store.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    }
    return {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, value) => {
            store.set(key, String(value));
        },
        removeItem: (key) => {
            store.delete(key);
        }
    };
}

/**
 * Valida e encapsula um Storage do navegador como StorageDriver.
 *
 * @param {Storage|null|undefined} storage
 * @returns {StorageDriver|null}
 */
export function createBrowserStorageDriver(storage) {
    if (
        !storage ||
        typeof storage.getItem !== 'function' ||
        typeof storage.setItem !== 'function'
    ) {
        return null;
    }
    return {
        getItem: (key) => storage.getItem(key),
        setItem: (key, value) => storage.setItem(key, value),
        removeItem: typeof storage.removeItem === 'function'
            ? (key) => storage.removeItem(key)
            : () => {}
    };
}

/**
 * Resolve o driver de armazenamento seguro respeitando injecao explicita.
 *
 * @param {StorageDriver|Storage|null|undefined} explicitStorage
 * @returns {StorageDriver|null}
 */
export function resolveStorageDriver(explicitStorage) {
    if (explicitStorage !== undefined) {
        return explicitStorage === null ? null : createBrowserStorageDriver(explicitStorage);
    }
    try {
        const local = typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
        return createBrowserStorageDriver(local);
    } catch {
        return null;
    }
}

/**
 * Cria um repositorio de entidade com contrato claro (load, read, save, write, reset, exists),
 * validacao de schema, isolamento por clone e recuperacao automatica de dados corrompidos.
 *
 * @template T
 * @param {{
 *   key: string,
 *   driver: StorageDriver|null,
 *   seedFactory: () => T,
 *   validate?: (value: unknown) => boolean,
 *   describeInvalid?: (value: unknown) => string|undefined,
 *   sanitize?: (value: T) => T,
 *   clone?: (value: T) => T
 * }} config
 */
export function createEntityRepository({
    key,
    driver,
    seedFactory,
    validate = (val) => Boolean(val),
    describeInvalid = null,
    sanitize = (val) => val,
    clone = deepClone
} = {}) {
    if (typeof key !== 'string' || !key.trim()) {
        throw new AppError(ERROR_CODES.STATE_ERROR, 'Chave de repositório inválida.');
    }
    if (typeof seedFactory !== 'function') {
        throw new AppError(ERROR_CODES.STATE_ERROR, 'seedFactory é obrigatória no repositório.');
    }

    let pendingQuarantine = null;

    function exists() {
        if (!driver) return false;
        try {
            return driver.getItem(key) !== null;
        } catch {
            return false;
        }
    }

    function persistRaw(value, { quarantine = true } = {}) {
        const sanitized = sanitize(clone(value));
        const serialized = JSON.stringify(sanitized);
        const bytes = getUtf8ByteLength(serialized);

        if (bytes > STORAGE_JSON_LIMITS.maxBytes) {
            return failResult(
                new AppError(
                    ERROR_CODES.STORAGE_WRITE_ERROR,
                    'Espaço de armazenamento local cheio. Remova um momento ou reduza os dados antes de salvar.',
                    {
                        context: {
                            key,
                            reason: 'size_exceeded',
                            bytes,
                            maxBytes: STORAGE_JSON_LIMITS.maxBytes
                        }
                    }
                )
            );
        }

        const depthProbe = measureJsonNestingDepth(serialized, STORAGE_JSON_LIMITS.maxDepth);
        if (!depthProbe.ok) {
            return failResult(
                new AppError(
                    ERROR_CODES.STORAGE_WRITE_ERROR,
                    'Os dados excedem o limite de aninhamento permitido para gravação local.',
                    { context: { key, reason: 'depth_exceeded' } }
                )
            );
        }

        const inspection = inspectJsonStructure(sanitized, {
            maxDepth: STORAGE_JSON_LIMITS.maxDepth,
            maxNodes: STORAGE_JSON_LIMITS.maxNodes
        });
        if (!inspection.ok) {
            return failResult(
                new AppError(
                    ERROR_CODES.STORAGE_WRITE_ERROR,
                    'Os dados excedem o limite estrutural permitido para gravação local.',
                    { context: { key, reason: inspection.reason } }
                )
            );
        }

        if (!driver) {
            return okResult(sanitized);
        }
        try {
            if (quarantine && pendingQuarantine !== null) {
                try {
                    driver.setItem(`${key}.recuperado.${Date.now()}`, pendingQuarantine);
                } catch {
                    // Quarentena nao bloqueia gravacao valida quando a cota estiver justa
                }
                pendingQuarantine = null;
            }
            driver.setItem(key, serialized);
            return okResult(clone(sanitized));
        } catch (error) {
            return failResult(error, {
                defaultCode: ERROR_CODES.STORAGE_WRITE_ERROR,
                context: { key }
            });
        }
    }

    function load() {
        let raw = null;
        let readError = null;

        if (driver) {
            try {
                raw = driver.getItem(key);
                if (raw) {
                    const parsedResult = parseJsonSafe(raw, STORAGE_JSON_LIMITS);
                    if (!parsedResult.ok) {
                        readError = new AppError(ERROR_CODES.CORRUPTED_DATA_ERROR, undefined, {
                            context: { key, reason: parsedResult.reason || 'invalid_json' }
                        });
                    } else if (validate(parsedResult.data)) {
                        pendingQuarantine = null;
                        const sanitized = sanitize(clone(parsedResult.data));
                        return {
                            ok: true,
                            data: sanitized,
                            source: 'storage'
                        };
                    } else {
                        readError = new AppError(ERROR_CODES.CORRUPTED_DATA_ERROR, undefined, {
                            context: { key, reason: 'schema_validation_failed' }
                        });
                    }
                }
            } catch (error) {
                readError = normalizeError(error, {
                    defaultCode: error instanceof SyntaxError
                        ? ERROR_CODES.CORRUPTED_DATA_ERROR
                        : ERROR_CODES.STORAGE_READ_ERROR,
                    context: { key }
                });
            }
        }

        const seeded = sanitize(clone(seedFactory()));
        if (raw || readError) {
            if (typeof raw === 'string' && raw.length > 0) {
                pendingQuarantine = raw;
            }
            return {
                ok: true,
                data: seeded,
                source: 'recovered',
                error: readError
            };
        }

        pendingQuarantine = null;
        const writeOutcome = persistRaw(seeded, { quarantine: false });

        return {
            ok: true,
            data: writeOutcome.ok ? writeOutcome.data : seeded,
            source: 'seed',
            error: writeOutcome.ok ? undefined : writeOutcome.error
        };
    }

    function read() {
        return load().data;
    }

    function save(value) {
        if (!validate(value)) {
            const detailMessage = typeof describeInvalid === 'function' ? describeInvalid(value) : undefined;
            return failResult(
                new AppError(
                    ERROR_CODES.VALIDATION_ERROR,
                    detailMessage || 'Os dados informados são inválidos para gravação.',
                    { context: { key } }
                )
            );
        }
        return persistRaw(value, { quarantine: true });
    }

    function write(value) {
        const result = save(value);
        if (!result.ok) {
            throw result.error;
        }
        return result.data;
    }

    function reset() {
        const seeded = sanitize(clone(seedFactory()));
        const result = persistRaw(seeded, { quarantine: false });
        if (!result.ok) {
            return {
                ok: false,
                data: seeded,
                error: result.error
            };
        }
        pendingQuarantine = null;
        return {
            ok: true,
            data: result.data
        };
    }

    return {
        key,
        exists,
        load,
        read,
        save,
        write,
        reset
    };
}
