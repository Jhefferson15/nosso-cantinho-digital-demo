import { ERROR_CODES, normalizeError } from '../core/errors.js';
import { createElement } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { createLogger } from '../core/logger.js';
import { showToast } from './feedback.js';

const defaultLogger = createLogger('error-boundary');

/**
 * Cria uma fronteira de erro (Error Boundary) reutilizavel para rotas e submodulos de UI.
 * Padroniza mensagens ao usuario, registra logs estruturados e oferece recuperacao segura.
 *
 * @param {{
 *   container?: Element|null,
 *   signal?: AbortSignal,
 *   title?: string,
 *   defaultCode?: string,
 *   homeHref?: string|null,
 *   onRetry?: (() => void)|null,
 *   onReset?: (() => void)|null,
 *   onError?: ((error: import('../core/errors.js').AppError) => void)|null,
 *   notifyToast?: (message: string, type?: string) => unknown,
 *   logger?: ReturnType<typeof createLogger>,
 *   doc?: Document
 * }} [options]
 */
export function createErrorBoundary(options = {}) {
    const {
        container = null,
        signal,
        title = 'Não foi possível exibir este conteúdo',
        defaultCode = ERROR_CODES.MODULE_LOAD_ERROR,
        homeHref = '#/',
        onRetry = null,
        onReset = null,
        onError = null,
        notifyToast = showToast,
        logger = defaultLogger,
        doc = container?.ownerDocument || globalThis.document
    } = options;

    const boundaryScope = createEventScope(signal);
    let fallbackActionsScope = null;

    function clearFallbackScope() {
        if (fallbackActionsScope) {
            fallbackActionsScope.dispose();
            fallbackActionsScope = null;
        }
    }

    boundaryScope.onDispose(clearFallbackScope);

    function renderFallback(rawError, renderOpts = {}) {
        const targetContainer = renderOpts.container || container;
        const appError = normalizeError(rawError, {
            defaultCode: renderOpts.defaultCode || defaultCode,
            fallbackMessage: renderOpts.fallbackMessage
        });

        if (!targetContainer) {
            return appError;
        }

        clearFallbackScope();
        fallbackActionsScope = boundaryScope.createChildScope();
        const actionsScope = fallbackActionsScope;

        const targetDoc = targetContainer.ownerDocument || doc;
        const actions = [];

        const retryHandler = renderOpts.onRetry !== undefined ? renderOpts.onRetry : onRetry;
        if (typeof retryHandler === 'function') {
            const retryBtn = createElement(
                'button',
                {
                    className: 'bujo-button error-boundary-retry',
                    text: 'Tentar novamente',
                    attrs: { type: 'button' }
                },
                targetDoc
            );
            actionsScope.on(retryBtn, 'click', () => {
                clearFallbackScope();
                retryHandler(appError);
            });
            actions.push(retryBtn);
        }

        const resetHandler = renderOpts.onReset !== undefined ? renderOpts.onReset : onReset;
        if (typeof resetHandler === 'function') {
            const resetBtn = createElement(
                'button',
                {
                    className: 'demo-reset-button error-boundary-reset',
                    text: 'Restaurar dados demo',
                    attrs: { type: 'button' }
                },
                targetDoc
            );
            actionsScope.on(resetBtn, 'click', () => {
                clearFallbackScope();
                resetHandler(appError);
            });
            actions.push(resetBtn);
        }

        const resolvedHomeHref = renderOpts.homeHref !== undefined ? renderOpts.homeHref : homeHref;
        if (resolvedHomeHref) {
            actions.push(
                createElement(
                    'a',
                    {
                        className: 'bujo-button status-card-action',
                        text: 'Voltar ao início',
                        attrs: {
                            href: resolvedHomeHref,
                            'data-link': true
                        }
                    },
                    targetDoc
                )
            );
        }

        const cardChildren = [
            createElement(
                'h2',
                {
                    className: 'error-boundary-title',
                    text: renderOpts.title || title
                },
                targetDoc
            ),
            createElement(
                'p',
                {
                    className: 'status-card-message error-boundary-message',
                    text: appError.userMessage
                },
                targetDoc
            ),
            createElement(
                'p',
                {
                    className: 'error-boundary-code',
                    text: `Código de referência: ${appError.code}`
                },
                targetDoc
            )
        ];

        if (actions.length > 0) {
            cardChildren.push(
                createElement(
                    'div',
                    {
                        className: 'error-boundary-actions',
                        children: actions
                    },
                    targetDoc
                )
            );
        }

        const card = createElement(
            'div',
            {
                className: 'card card--centered error-boundary-card',
                attrs: {
                    role: 'alert',
                    'aria-live': 'assertive'
                },
                children: cardChildren
            },
            targetDoc
        );

        targetContainer.replaceChildren(card);
        return appError;
    }

    function handleCapturedError(rawError, opts = {}) {
        const appError = normalizeError(rawError, {
            defaultCode: opts.defaultCode || defaultCode,
            fallbackMessage: opts.fallbackMessage,
            context: opts.context
        });

        logger.error('Erro capturado pela fronteira de interface.', {
            code: appError.code,
            message: appError.message,
            context: appError.context
        });

        if (typeof onError === 'function') {
            try {
                onError(appError);
            } catch {
                // Evita falha em cascata no callback de observabilidade
            }
        }

        if (opts.childScope && typeof opts.childScope.dispose === 'function' && opts.mode !== 'toast') {
            opts.childScope.dispose();
        }

        if (opts.mode === 'toast') {
            if (typeof notifyToast === 'function') {
                notifyToast(appError.userMessage, 'error');
            }
            return appError;
        }

        if (opts.container || container) {
            renderFallback(appError, opts);
        } else if (typeof notifyToast === 'function') {
            notifyToast(appError.userMessage, 'error');
        }

        return appError;
    }

    function run(fn, opts = {}) {
        try {
            const value = fn();
            return { ok: true, value };
        } catch (error) {
            const appError = handleCapturedError(error, opts);
            return { ok: false, error: appError };
        }
    }

    async function runAsync(fn, opts = {}) {
        try {
            const value = await fn();
            return { ok: true, value };
        } catch (error) {
            if (error?.name === 'AbortError' || opts.signal?.aborted || boundaryScope.isAborted()) {
                return { ok: false, aborted: true };
            }
            const appError = handleCapturedError(error, opts);
            return { ok: false, error: appError };
        }
    }

    function reportError(rawError, fallbackMessage) {
        return handleCapturedError(rawError, {
            mode: 'toast',
            fallbackMessage
        });
    }

    return {
        run,
        runAsync,
        renderFallback,
        reportError,
        dispose: boundaryScope.dispose
    };
}

/**
 * Registra manipuladores globais de erro nao tratado e promises rejeitadas na janela.
 *
 * @param {{
 *   target?: EventTarget|null,
 *   signal?: AbortSignal,
 *   notifyToast?: (message: string, type?: string) => unknown,
 *   logger?: ReturnType<typeof createLogger>,
 *   onError?: (error: import('../core/errors.js').AppError) => void
 * }} [options]
 */
export function installGlobalErrorBoundary(options = {}) {
    const {
        target = typeof globalThis.window !== 'undefined' ? globalThis.window : null,
        signal,
        notifyToast = showToast,
        logger = defaultLogger,
        onError = null
    } = options;

    const scope = createEventScope(signal);
    if (!target) {
        return scope;
    }

    function handleGlobalFailure(rawError, source) {
        if (rawError?.name === 'AbortError') {
            return;
        }
        const appError = normalizeError(rawError, {
            defaultCode: ERROR_CODES.UNEXPECTED_ERROR,
            context: { source }
        });

        logger.error('Falha global interceptada pela fronteira de erro.', {
            source,
            code: appError.code,
            message: appError.message
        });

        if (typeof onError === 'function') {
            try {
                onError(appError);
            } catch {
                // Evita erro secundario
            }
        }

        if (typeof notifyToast === 'function') {
            notifyToast(appError.userMessage, 'error');
        }
    }

    scope.on(target, 'error', (event) => {
        handleGlobalFailure(event?.error || event?.message || 'Erro de execução.', 'window.error');
    });

    scope.on(target, 'unhandledrejection', (event) => {
        handleGlobalFailure(event?.reason, 'window.unhandledrejection');
    });

    return scope;
}
