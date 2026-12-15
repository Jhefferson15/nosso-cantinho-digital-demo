export const ERROR_CODES = Object.freeze({
    VALIDATION_ERROR: 'VALIDATION_ERROR',
    STORAGE_READ_ERROR: 'STORAGE_READ_ERROR',
    STORAGE_WRITE_ERROR: 'STORAGE_WRITE_ERROR',
    CORRUPTED_DATA_ERROR: 'CORRUPTED_DATA_ERROR',
    NETWORK_ERROR: 'NETWORK_ERROR',
    NOT_FOUND_ERROR: 'NOT_FOUND_ERROR',
    MODULE_LOAD_ERROR: 'MODULE_LOAD_ERROR',
    STATE_ERROR: 'STATE_ERROR',
    UNEXPECTED_ERROR: 'UNEXPECTED_ERROR'
});

export const ERROR_MESSAGES = Object.freeze({
    [ERROR_CODES.VALIDATION_ERROR]: 'Verifique os dados informados antes de continuar.',
    [ERROR_CODES.STORAGE_READ_ERROR]: 'Não foi possível ler os dados locais. O estado inicial foi utilizado.',
    [ERROR_CODES.STORAGE_WRITE_ERROR]: 'Não foi possível salvar as alterações localmente. Verifique o espaço disponível no navegador.',
    [ERROR_CODES.CORRUPTED_DATA_ERROR]: 'Os dados salvos estavam inconsistentes e foram restaurados para o padrão da demonstração.',
    [ERROR_CODES.NETWORK_ERROR]: 'Falha de rede ao carregar o recurso solicitado.',
    [ERROR_CODES.NOT_FOUND_ERROR]: 'O conteúdo ou módulo solicitado não foi encontrado.',
    [ERROR_CODES.MODULE_LOAD_ERROR]: 'Não foi possível carregar este módulo no momento.',
    [ERROR_CODES.STATE_ERROR]: 'O estado da aplicação encontrou uma inconsistência e foi protegido.',
    [ERROR_CODES.UNEXPECTED_ERROR]: 'Ocorreu um erro inesperado na interface.'
});

const VALID_ERROR_CODE_SET = new Set(Object.values(ERROR_CODES));

/**
 * Representa um erro padronizado da aplicacao com codigo canonico e mensagem segura para UI.
 */
export class AppError extends Error {
    /**
     * @param {string} code
     * @param {string} [userMessage]
     * @param {{
     *   cause?: unknown,
     *   context?: Record<string, unknown>,
     *   recoverable?: boolean,
     *   technicalMessage?: string
     * }} [options]
     */
    constructor(code, userMessage, options = {}) {
        const resolvedCode = VALID_ERROR_CODE_SET.has(code) ? code : ERROR_CODES.UNEXPECTED_ERROR;
        const resolvedMessage = typeof userMessage === 'string' && userMessage.trim()
            ? userMessage.trim()
            : ERROR_MESSAGES[resolvedCode];
        super(options.technicalMessage || resolvedMessage);
        this.name = 'AppError';
        this.code = resolvedCode;
        this.userMessage = resolvedMessage;
        this.context = options.context && typeof options.context === 'object' ? { ...options.context } : {};
        this.recoverable = options.recoverable !== undefined ? Boolean(options.recoverable) : true;
        if (options.cause !== undefined) {
            this.cause = options.cause;
        }
    }
}

function isStorageQuotaError(error) {
    if (!error || typeof error !== 'object') return false;
    const name = String(error.name || '');
    const code = Number(error.code);
    return (
        name === 'QuotaExceededError' ||
        name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        code === 22 ||
        code === 1014
    );
}

function safeErrorToString(value, fallback) {
    if (typeof value === 'string') return value;
    if (value === null || value === undefined) return fallback;
    try {
        return String(value);
    } catch {
        return fallback;
    }
}

/**
 * Converte qualquer valor lancado ou retornado como erro para uma instancia padronizada de AppError.
 *
 * @param {unknown} error
 * @param {{ defaultCode?: string, fallbackMessage?: string, context?: Record<string, unknown>, recoverable?: boolean }} [defaults]
 * @returns {AppError}
 */
export function normalizeError(error, defaults = {}) {
    if (error instanceof AppError) {
        if (!defaults.context) {
            return error;
        }
        return new AppError(error.code, error.userMessage, {
            cause: error.cause,
            context: { ...error.context, ...defaults.context },
            recoverable: error.recoverable,
            technicalMessage: error.message
        });
    }

    const fallbackCode = VALID_ERROR_CODE_SET.has(defaults.defaultCode)
        ? defaults.defaultCode
        : ERROR_CODES.UNEXPECTED_ERROR;

    let detectedCode = fallbackCode;
    if (isStorageQuotaError(error)) {
        detectedCode = ERROR_CODES.STORAGE_WRITE_ERROR;
    } else if (error instanceof SyntaxError && fallbackCode === ERROR_CODES.STORAGE_READ_ERROR) {
        detectedCode = ERROR_CODES.CORRUPTED_DATA_ERROR;
    }

    const fallbackMessage = typeof defaults.fallbackMessage === 'string' && defaults.fallbackMessage.trim()
        ? defaults.fallbackMessage.trim()
        : ERROR_MESSAGES[detectedCode];

    const technicalMessage = error instanceof Error
        ? error.message
        : safeErrorToString(error, fallbackMessage);

    const explicitUserMessage = detectedCode === ERROR_CODES.STORAGE_WRITE_ERROR
        ? ERROR_MESSAGES[ERROR_CODES.STORAGE_WRITE_ERROR]
        : fallbackMessage;

    return new AppError(detectedCode, explicitUserMessage, {
        cause: error,
        context: defaults.context,
        recoverable: defaults.recoverable,
        technicalMessage
    });
}

/**
 * Extrai uma mensagem consistente e segura para exibicao ao usuario.
 *
 * @param {unknown} error
 * @param {string} [fallbackMessage]
 * @returns {string}
 */
export function toUserErrorMessage(error, fallbackMessage = ERROR_MESSAGES[ERROR_CODES.UNEXPECTED_ERROR]) {
    if (error instanceof AppError) {
        return error.userMessage;
    }
    if (typeof error === 'string' && error.trim()) {
        return error.trim();
    }
    const normalized = normalizeError(error, { fallbackMessage });
    return normalized.userMessage;
}

/**
 * Cria resultado padronizado de sucesso para servicos e repositorios.
 *
 * @template T
 * @param {T} data
 * @returns {{ ok: true, data: T }}
 */
export function okResult(data) {
    return { ok: true, data };
}

/**
 * Cria resultado padronizado de falha para servicos e repositorios.
 *
 * @param {unknown} error
 * @param {{ defaultCode?: string, fallbackMessage?: string, context?: Record<string, unknown> }} [defaults]
 * @returns {{ ok: false, error: AppError }}
 */
export function failResult(error, defaults = {}) {
    return {
        ok: false,
        error: normalizeError(error, defaults)
    };
}
