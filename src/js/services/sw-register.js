import { createLogger } from '../core/logger.js';
import { PWA_SW_MESSAGES, validateSwMessage } from '../core/pwa-ui-logic.js';

const logger = createLogger('sw-register');

/**
 * Solicita ativacao imediata de um Service Worker em espera (fase waiting).
 *
 * @param {ServiceWorkerRegistration|null|undefined} registration
 * @returns {boolean}
 */
export function applyServiceWorkerUpdate(registration) {
    const waiting = registration?.waiting;
    if (!waiting || typeof waiting.postMessage !== 'function') {
        return false;
    }
    waiting.postMessage({ type: PWA_SW_MESSAGES.SKIP_WAITING });
    return true;
}

/**
 * Solicita checagem de atualizacao do Service Worker sem propagar falhas de rede.
 *
 * @param {ServiceWorkerRegistration|null|undefined} registration
 * @returns {Promise<ServiceWorkerRegistration|null>}
 */
export function checkForServiceWorkerUpdates(registration) {
    if (!registration || typeof registration.update !== 'function') {
        return Promise.resolve(null);
    }
    return registration.update().catch((error) => {
        logger.debug('Checagem de atualização do ServiceWorker ignorada.', {
            error: error?.message || String(error)
        });
        return null;
    });
}

/**
 * Consulta o status dos caches ativos diretamente ao Service Worker controlador.
 *
 * @param {ServiceWorkerRegistration|null|undefined} registration
 * @param {{ timeoutMs?: number, MessageChannelCtor?: typeof MessageChannel }} [options]
 * @returns {Promise<{ version?: string, buckets?: Record<string, number> }|null>}
 */
export function requestCacheStatus(registration, options = {}) {
    const targetWorker = registration?.active;
    const ChannelCtor = options.MessageChannelCtor || globalThis.MessageChannel;
    if (!targetWorker || typeof targetWorker.postMessage !== 'function' || typeof ChannelCtor !== 'function') {
        return Promise.resolve(null);
    }

    const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 1500;

    return new Promise((resolve) => {
        const channel = new ChannelCtor();
        let settled = false;
        let timerId = null;

        const finish = (value) => {
            if (settled) return;
            settled = true;
            if (timerId !== null) {
                clearTimeout(timerId);
                timerId = null;
            }
            channel.port1?.close?.();
            channel.port2?.close?.();
            resolve(value);
        };

        timerId = setTimeout(() => finish(null), timeoutMs);
        channel.port1.onmessage = (event) => {
            const parsed = validateSwMessage(event?.data);
            if (parsed.valid && parsed.type === PWA_SW_MESSAGES.CACHE_STATUS) {
                finish({
                    version: event.data.version,
                    buckets: event.data.buckets || {}
                });
                return;
            }
            finish(null);
        };

        try {
            targetWorker.postMessage({ type: PWA_SW_MESSAGES.GET_CACHE_STATUS }, [channel.port2]);
        } catch {
            finish(null);
        }
    });
}

/**
 * Registra o Service Worker local com ciclo de atualizacao controlado e mensagens validadas.
 *
 * @param {{
 *   navigatorObj?: Navigator|null,
 *   windowObj?: Window|EventTarget|null,
 *   onRegistered?: (registration: ServiceWorkerRegistration) => void,
 *   onUpdateAvailable?: (info: { registration: ServiceWorkerRegistration, applyUpdate: () => boolean }) => void,
 *   onControllerChange?: () => void,
 *   onMessage?: (message: { valid: boolean, type?: string, version?: string, tag?: string }) => void
 * }} [options]
 */
export function registerServiceWorker(options = {}) {
    const nav = options.navigatorObj !== undefined ? options.navigatorObj : globalThis.navigator;
    const win = options.windowObj !== undefined ? options.windowObj : globalThis.window;

    if (!nav || !('serviceWorker' in nav) || !nav.serviceWorker || !win) {
        return null;
    }

    const swContainer = nav.serviceWorker;
    let activeRegistration = null;
    let controllerReloadHandled = false;
    const scopeController = new AbortController();
    const { signal } = scopeController;

    const notifyUpdateReady = (registration) => {
        if (typeof options.onUpdateAvailable === 'function') {
            options.onUpdateAvailable({
                registration,
                applyUpdate: () => applyServiceWorkerUpdate(registration)
            });
        }
    };

    const monitorInstallingWorker = (registration, installing) => {
        if (!installing || typeof installing.addEventListener !== 'function') {
            return;
        }
        installing.addEventListener(
            'statechange',
            () => {
                if (installing.state === 'installed' && swContainer.controller) {
                    notifyUpdateReady(registration);
                }
            },
            { signal }
        );
    };

    if (typeof swContainer.addEventListener === 'function') {
        swContainer.addEventListener(
            'controllerchange',
            () => {
                if (controllerReloadHandled) return;
                controllerReloadHandled = true;
                options.onControllerChange?.();
            },
            { signal }
        );

        swContainer.addEventListener(
            'message',
            (event) => {
                const parsed = validateSwMessage(event?.data);
                if (parsed.valid) {
                    options.onMessage?.(parsed);
                }
            },
            { signal }
        );
    }

    const performRegistration = () =>
        swContainer
            .register('./sw.js', { type: 'module' })
            .then((registration) => {
                activeRegistration = registration;
                logger.info('ServiceWorker registrado com sucesso.', {
                    scope: registration?.scope
                });

                if (registration?.waiting && swContainer.controller) {
                    notifyUpdateReady(registration);
                }

                if (typeof registration?.addEventListener === 'function') {
                    registration.addEventListener(
                        'updatefound',
                        () => {
                            monitorInstallingWorker(registration, registration.installing);
                        },
                        { signal }
                    );
                }

                options.onRegistered?.(registration);
                return registration;
            })
            .catch((error) => {
                logger.warn('Falha ao registrar o ServiceWorker.', {
                    error: error?.message || String(error)
                });
                return null;
            });

    win.addEventListener('load', performRegistration, { once: true, signal });

    return {
        getRegistration: () => activeRegistration,
        applyUpdate: () => applyServiceWorkerUpdate(activeRegistration),
        checkForUpdates: () => checkForServiceWorkerUpdates(activeRegistration),
        dispose: () => scopeController.abort()
    };
}
