import { createEventScope } from '../core/lifecycle.js';
import { createLogger } from '../core/logger.js';
import {
    PWA_SW_MESSAGES,
    buildConnectivityViewModel
} from '../core/pwa-ui-logic.js';
import { appState } from './app-store.js';
import {
    checkForServiceWorkerUpdates,
    registerServiceWorker,
    requestCacheStatus
} from './sw-register.js';
import { syncQueueService } from './sync-queue-service.js';

const defaultLogger = createLogger('pwa-manager');
const INSTALL_PROMPT_METHOD = 'prompt';

function detectStandaloneMode(win, nav) {
    try {
        if (typeof win?.matchMedia === 'function' && win.matchMedia('(display-mode: standalone)').matches) {
            return true;
        }
    } catch {
        // Ignora ambientes sem matchMedia completo
    }
    return Boolean(nav?.standalone === true);
}

/**
 * Cria o orquestrador central de capacidades PWA (atualizacao do SW, instalacao,
 * conectividade e fila de sincronizacao offline).
 *
 * @param {{
 *   stateContainer?: ReturnType<typeof import('./app-store.js').createAppStateContainer>,
 *   syncQueue?: ReturnType<typeof import('./sync-queue-service.js').createSyncQueueService>,
 *   windowObj?: Window|EventTarget|null,
 *   navigatorObj?: Navigator|null,
 *   reloadPage?: () => void,
 *   registerSwFn?: typeof registerServiceWorker,
 *   logger?: ReturnType<typeof createLogger>
 * }} [options]
 */
export function createPwaManager(options = {}) {
    const logger = options.logger || defaultLogger;
    const stateContainer = options.stateContainer || appState;
    const syncQueue = options.syncQueue || syncQueueService;
    const windowObj = options.windowObj !== undefined
        ? options.windowObj
        : (typeof globalThis.window !== 'undefined' ? globalThis.window : null);
    const navigatorObj = options.navigatorObj !== undefined
        ? options.navigatorObj
        : (typeof globalThis.navigator !== 'undefined' ? globalThis.navigator : null);
    const reloadPage = typeof options.reloadPage === 'function'
        ? options.reloadPage
        : () => windowObj?.location?.reload?.();
    const registerSwFn = typeof options.registerSwFn === 'function'
        ? options.registerSwFn
        : registerServiceWorker;

    const scope = createEventScope();
    const listeners = new Set();

    let started = false;
    let swHandle = null;
    let deferredInstallPrompt = null;
    let updateApplyCallback = null;
    let waitingUserUpdateReload = false;

    const internalState = {
        swRegistered: false,
        swUpdateAvailable: false,
        updateDismissed: false,
        swVersion: null,
        cacheBuckets: null,
        canInstall: false,
        isStandalone: detectStandaloneMode(windowObj, navigatorObj),
        installDismissed: false
    };

    function getState() {
        const queueStatus = syncQueue.getStatus();
        const viewModel = buildConnectivityViewModel({
            online: queueStatus.online,
            isSyncing: queueStatus.isSyncing,
            queueSummary: queueStatus.summary,
            swUpdateAvailable: internalState.swUpdateAvailable,
            updateDismissed: internalState.updateDismissed,
            canInstall: internalState.canInstall,
            isStandalone: internalState.isStandalone,
            installDismissed: internalState.installDismissed
        });

        return {
            ...internalState,
            ...queueStatus,
            viewModel
        };
    }

    function notify() {
        const snapshot = getState();
        for (const listener of [...listeners]) {
            try {
                listener(snapshot);
            } catch {
                // Isola falhas de ouvintes de UI
            }
        }
    }

    async function refreshCacheStatus() {
        const registration = swHandle?.getRegistration?.();
        if (!registration) {
            return null;
        }
        const status = await requestCacheStatus(registration);
        if (status) {
            internalState.swVersion = status.version || internalState.swVersion;
            internalState.cacheBuckets = status.buckets || null;
            notify();
        }
        return status;
    }

    function start() {
        if (started) {
            return getState();
        }
        started = true;

        syncQueue.subscribe(
            (nextQueueStatus) => {
                notify();
                if (nextQueueStatus.online && swHandle?.getRegistration?.()) {
                    checkForServiceWorkerUpdates(swHandle.getRegistration());
                }
            },
            { signal: scope.signal }
        );

        if (typeof stateContainer?.onPersistedMutation === 'function') {
            stateContainer.onPersistedMutation(
                ({ sliceName, action }) => {
                    if (!syncQueue.isOnline()) {
                        syncQueue.enqueue({
                            entity: sliceName,
                            actionType: action?.type || `${sliceName}/update`,
                            payload: action || {}
                        });
                    }
                },
                { signal: scope.signal }
            );
        }

        if (windowObj && typeof windowObj.addEventListener === 'function') {
            scope.on(windowObj, 'beforeinstallprompt', (event) => {
                if (typeof event?.preventDefault === 'function') {
                    event.preventDefault();
                }
                deferredInstallPrompt = event;
                internalState.canInstall = true;
                internalState.installDismissed = false;
                logger.info('Prompt de instalação PWA capturado e pronto para o usuário.');
                notify();
            });

            scope.on(windowObj, 'appinstalled', () => {
                deferredInstallPrompt = null;
                internalState.canInstall = false;
                internalState.isStandalone = true;
                internalState.installDismissed = true;
                logger.info('Aplicação instalada via PWA.');
                notify();
            });
        }

        swHandle = registerSwFn({
            navigatorObj,
            windowObj,
            onRegistered: () => {
                internalState.swRegistered = true;
                notify();
                refreshCacheStatus();
            },
            onUpdateAvailable: ({ applyUpdate }) => {
                updateApplyCallback = applyUpdate;
                internalState.swUpdateAvailable = true;
                internalState.updateDismissed = false;
                logger.info('Nova versão do Service Worker disponível.');
                notify();
            },
            onControllerChange: () => {
                if (waitingUserUpdateReload) {
                    waitingUserUpdateReload = false;
                    reloadPage();
                }
            },
            onMessage: (message) => {
                if (message.type === PWA_SW_MESSAGES.SW_ACTIVATED) {
                    internalState.swVersion = message.version || internalState.swVersion;
                    notify();
                    refreshCacheStatus();
                } else if (message.type === PWA_SW_MESSAGES.SYNC_QUEUE_TRIGGER) {
                    syncQueue.flush({ retryFailed: false });
                }
            }
        });

        notify();
        return getState();
    }

    async function triggerInstall() {
        if (!deferredInstallPrompt || typeof deferredInstallPrompt[INSTALL_PROMPT_METHOD] !== 'function') {
            return { ok: false, outcome: 'unavailable' };
        }
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = null;
        internalState.canInstall = false;
        notify();

        try {
            await promptEvent[INSTALL_PROMPT_METHOD]();
            const choice = await promptEvent.userChoice;
            const outcome = choice?.outcome || 'dismissed';
            if (outcome === 'accepted') {
                internalState.isStandalone = true;
                internalState.installDismissed = true;
            } else {
                internalState.installDismissed = true;
            }
            notify();
            return { ok: true, outcome };
        } catch (error) {
            logger.warn('Erro ao exibir prompt de instalação PWA.', {
                error: error?.message || String(error)
            });
            internalState.installDismissed = true;
            notify();
            return { ok: false, outcome: 'error' };
        }
    }

    function dismissInstallPrompt() {
        internalState.installDismissed = true;
        notify();
    }

    function applyUpdate() {
        const applied = typeof updateApplyCallback === 'function'
            ? updateApplyCallback()
            : Boolean(swHandle?.applyUpdate?.());

        if (applied) {
            waitingUserUpdateReload = true;
            internalState.swUpdateAvailable = false;
            internalState.updateDismissed = true;
            notify();
            return true;
        }
        return false;
    }

    function dismissUpdatePrompt() {
        internalState.updateDismissed = true;
        notify();
    }

    async function checkForUpdates() {
        const res = await swHandle?.checkForUpdates?.();
        await refreshCacheStatus();
        return res || null;
    }

    function syncNow(opts = { retryFailed: true }) {
        return syncQueue.flush(opts);
    }

    function clearSynced() {
        return syncQueue.clearSynced();
    }

    function discardPending() {
        return syncQueue.discardAll();
    }

    function subscribe(listener, subOptions = {}) {
        if (typeof listener !== 'function') {
            return () => {};
        }
        if (subOptions.signal?.aborted) {
            return () => {};
        }
        listeners.add(listener);
        const unsubscribe = () => {
            listeners.delete(listener);
        };
        if (subOptions.signal) {
            subOptions.signal.addEventListener('abort', unsubscribe, { once: true });
        }
        return unsubscribe;
    }

    function dispose() {
        listeners.clear();
        swHandle?.dispose?.();
        scope.dispose();
        started = false;
    }

    return {
        start,
        getState,
        subscribe,
        triggerInstall,
        dismissInstallPrompt,
        applyUpdate,
        dismissUpdatePrompt,
        checkForUpdates,
        refreshCacheStatus,
        syncNow,
        clearSynced,
        discardPending,
        dispose
    };
}

export const pwaManager = createPwaManager();
