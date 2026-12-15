export const LOG_LEVELS = Object.freeze({
    silent: 0,
    error: 1,
    warn: 2,
    info: 3,
    debug: 4
});

export const DEFAULT_LOG_LEVEL = 'silent';

let globalLogLevel = DEFAULT_LOG_LEVEL;
let globalLogSink = null;

/**
 * Normaliza o nivel de log informado para um dos niveis suportados.
 * Qualquer valor invalido retorna 'silent' (desligado por padrao).
 *
 * @param {unknown} level
 * @returns {'silent'|'error'|'warn'|'info'|'debug'}
 */
export function normalizeLogLevel(level) {
    if (typeof level !== 'string') {
        return DEFAULT_LOG_LEVEL;
    }
    const normalized = level.trim().toLowerCase();
    return Object.hasOwn(LOG_LEVELS, normalized) ? normalized : DEFAULT_LOG_LEVEL;
}

/**
 * Configura o nivel global e o destino opcional do logger estruturado.
 *
 * @param {{ level?: string, sink?: object|null }} [config]
 */
export function configureLogger(config = {}) {
    if (config.level !== undefined) {
        globalLogLevel = normalizeLogLevel(config.level);
    }
    if (config.sink !== undefined) {
        globalLogSink = config.sink;
    }
}

/**
 * Retorna o nivel de log global ativo.
 *
 * @returns {'silent'|'error'|'warn'|'info'|'debug'}
 */
export function getLogLevel() {
    return globalLogLevel;
}

function resolveDefaultSink() {
    if (globalLogSink) return globalLogSink;
    return typeof globalThis.console === 'object' && globalThis.console !== null
        ? globalThis.console
        : null;
}

/**
 * Cria um logger estruturado com niveis e desligado por padrao ('silent').
 *
 * @param {string} [namespace]
 * @param {{ level?: string, sink?: object|null }} [options]
 */
export function createLogger(namespace = 'app', options = {}) {
    let instanceLevel = options.level !== undefined ? normalizeLogLevel(options.level) : null;
    const explicitSink = options.sink;

    function getActiveLevel() {
        return instanceLevel ?? globalLogLevel;
    }

    function emit(level, message, context) {
        const activeLevel = getActiveLevel();
        if (LOG_LEVELS[level] > LOG_LEVELS[activeLevel]) {
            return null;
        }

        const entry = {
            timestamp: new Date().toISOString(),
            level,
            namespace: String(namespace || 'app'),
            message: String(message ?? '')
        };

        if (context !== undefined) {
            entry.context = context;
        }

        const sink = explicitSink !== undefined ? explicitSink : resolveDefaultSink();
        if (sink) {
            const writer = typeof sink[level] === 'function'
                ? sink[level]
                : (typeof sink.log === 'function' ? sink.log : null);
            if (writer) {
                writer.call(sink, entry);
            }
        }

        return entry;
    }

    return {
        getLevel: getActiveLevel,
        setLevel: (nextLevel) => {
            instanceLevel = nextLevel === null ? null : normalizeLogLevel(nextLevel);
        },
        error: (message, context) => emit('error', message, context),
        warn: (message, context) => emit('warn', message, context),
        info: (message, context) => emit('info', message, context),
        debug: (message, context) => emit('debug', message, context)
    };
}

export const appLogger = createLogger('app');
