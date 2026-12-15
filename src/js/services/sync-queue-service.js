import { AppError, ERROR_CODES, failResult, okResult } from '../core/errors.js';
import { createEventScope } from '../core/lifecycle.js';
import { createLogger } from '../core/logger.js';
import {
    SYNC_QUEUE_STORAGE_KEY,
    SYNC_STATUS,
    enqueueSyncOperation,
    isValidSyncQueueList,
    markItemFailed,
    markItemSynced,
    markItemSyncing,
    pruneSyncedItems,
    resetFailedItemsForRetry,
    sanitizeSyncQueueList,
    summarizeSyncQueue
} from '../core/sync-queue-logic.js';
import { createEntityRepository, resolveStorageDriver } from '../repositories/storage-repository.js';

const defaultLogger = createLogger('sync-queue');
const BACKGROUND_SYNC_TAG = 'ncd-sync-queue';

/**
 * Cria servico de fila de sincronizacao local para operacoes offline.
 *
 * @param {{
 *   storage?: import('../repositories/storage-repository.js').StorageDriver|Storage|null,
 *   navigatorObj?: Navigator|null,
 *   windowObj?: Window|EventTarget|null,
 *   transport?: (item: object) => Promise<unknown>|unknown,
 *   nowFn?: () => string,
 *   logger?: ReturnType<typeof createLogger>,
 *   onBackgroundSyncError?: (error: unknown) => void
 * }} [options]
 */
export function createSyncQueueService(options = {}) {
    const logger = options.logger || defaultLogger;
    const driver = resolveStorageDriver(options.storage);
    const navigatorObj = options.navigatorObj !== undefined
        ? options.navigatorObj
        : (typeof globalThis.navigator !== 'undefined' ? globalThis.navigator : null);
    const windowObj = options.windowObj !== undefined
        ? options.windowObj
        : (typeof globalThis.window !== 'undefined' ? globalThis.window : null);
    const nowFn = typeof options.nowFn === 'function' ? options.nowFn : () => new Date().toISOString();
    const transport = typeof options.transport === 'function'
        ? options.transport
        : async () => ({ syncedLocally: true });

    const repo = createEntityRepository({
        key: SYNC_QUEUE_STORAGE_KEY,
        driver,
        seedFactory: () => [],
        validate: isValidSyncQueueList,
        sanitize: sanitizeSyncQueueList
    });

    const scope = createEventScope();
    const listeners = new Set();

    let queue = repo.read();
    let online = navigatorObj?.onLine !== false;
    let isSyncing = false;
    let lastSyncedAt = null;
    let inFlightFlush = null;

    function getQueue() {
        return queue.map((item) => ({ ...item }));
    }

    function getSummary() {
        return summarizeSyncQueue(queue);
    }

    function getStatus() {
        return {
            online,
            isSyncing,
            lastSyncedAt,
            queue: getQueue(),
            summary: getSummary()
        };
    }

    function notify() {
        const snapshot = getStatus();
        for (const listener of [...listeners]) {
            try {
                listener(snapshot);
            } catch {
                // Isola falhas de ouvintes
            }
        }
    }

    function persistQueue(nextQueue) {
        const writeRes = repo.save(nextQueue);
        if (!writeRes.ok) {
            logger.error('Falha ao persistir fila de sincronização local.', {
                code: writeRes.error?.code
            });
            return writeRes;
        }
        queue = writeRes.data;
        return okResult(queue);
    }

    function scheduleBackgroundSync() {
        const sw = navigatorObj?.serviceWorker;
        if (!sw || !sw.ready || typeof sw.ready.then !== 'function') {
            return Promise.resolve(false);
        }
        return sw.ready
            .then((registration) => {
                if (registration?.sync && typeof registration.sync.register === 'function') {
                    return registration.sync.register(BACKGROUND_SYNC_TAG).then(() => true);
                }
                return false;
            })
            .catch((error) => {
                logger.warn('Background Sync indisponível; sincronização continuará no evento online.', {
                    error: error?.message || String(error)
                });
                options.onBackgroundSyncError?.(error);
                return false;
            });
    }

    function enqueue(operation, enqueueOptions = {}) {
        const onlyWhenOffline = enqueueOptions.onlyWhenOffline !== false;
        if (onlyWhenOffline && online && !enqueueOptions.force) {
            return okResult({ skipped: true, reason: 'online' });
        }

        const result = enqueueSyncOperation(queue, operation, {
            id: enqueueOptions.id,
            now: nowFn(),
            maxAttempts: enqueueOptions.maxAttempts
        });

        if (!result.ok) {
            return failResult(new AppError(ERROR_CODES.VALIDATION_ERROR, result.error));
        }

        const persisted = persistQueue(result.queue);
        if (!persisted.ok) {
            return persisted;
        }

        logger.info('Operação enfileirada para sincronização.', {
            id: result.item.id,
            entity: result.item.entity,
            actionType: result.item.actionType
        });

        scheduleBackgroundSync();
        notify();
        return okResult({ skipped: false, item: result.item, summary: getSummary() });
    }

    async function flush(flushOptions = {}) {
        if (inFlightFlush) {
            return inFlightFlush;
        }

        if (!online) {
            return {
                ok: false,
                offline: true,
                syncedCount: 0,
                failedCount: 0,
                summary: getSummary()
            };
        }

        inFlightFlush = (async () => {
            if (flushOptions.retryFailed) {
                const retried = resetFailedItemsForRetry(queue, {
                    includeExhausted: true,
                    now: nowFn()
                });
                persistQueue(retried);
            }

            const candidates = queue.filter(
                (item) =>
                    item.status === SYNC_STATUS.PENDING ||
                    (item.status === SYNC_STATUS.FAILED && item.attempts < item.maxAttempts)
            );

            if (candidates.length === 0) {
                return {
                    ok: true,
                    offline: false,
                    syncedCount: 0,
                    failedCount: 0,
                    summary: getSummary()
                };
            }

            isSyncing = true;
            notify();

            let syncedCount = 0;
            let failedCount = 0;

            try {
                for (const item of candidates) {
                    if (!online) {
                        break;
                    }

                    const syncingQueue = markItemSyncing(queue, item.id, nowFn());
                    persistQueue(syncingQueue);
                    notify();

                    try {
                        await transport({ ...item });
                        const syncedQueue = markItemSynced(queue, item.id, nowFn());
                        persistQueue(syncedQueue);
                        syncedCount += 1;
                    } catch (error) {
                        const message = error?.userMessage || error?.message || 'Falha na sincronização da operação.';
                        const failedQueue = markItemFailed(queue, item.id, message, nowFn());
                        persistQueue(failedQueue);
                        failedCount += 1;
                        logger.warn('Falha ao sincronizar item da fila.', {
                            id: item.id,
                            actionType: item.actionType,
                            error: message
                        });
                    }
                }

                if (syncedCount > 0) {
                    lastSyncedAt = nowFn();
                }

                return {
                    ok: failedCount === 0,
                    offline: !online,
                    syncedCount,
                    failedCount,
                    summary: getSummary()
                };
            } finally {
                isSyncing = false;
                inFlightFlush = null;
                notify();
            }
        })();

        return inFlightFlush;
    }

    function clearSynced() {
        const nextQueue = pruneSyncedItems(queue);
        const persisted = persistQueue(nextQueue);
        if (persisted.ok) {
            notify();
        }
        return persisted;
    }

    function discardAll() {
        const resetRes = repo.reset();
        queue = resetRes.data;
        notify();
        return resetRes.ok ? okResult(queue) : failResult(resetRes.error);
    }

    function setOnlineStatus(nextOnline) {
        const normalized = Boolean(nextOnline);
        if (normalized === online) {
            return;
        }
        online = normalized;
        notify();
        if (online) {
            const summary = getSummary();
            if (summary.actionable > 0) {
                flush({ retryFailed: false });
            }
        }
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

    if (windowObj && typeof windowObj.addEventListener === 'function') {
        scope.on(windowObj, 'online', () => setOnlineStatus(true));
        scope.on(windowObj, 'offline', () => setOnlineStatus(false));
    }

    return {
        getQueue,
        getSummary,
        getStatus,
        isOnline: () => online,
        enqueue,
        flush,
        clearSynced,
        discardAll,
        setOnlineStatus,
        scheduleBackgroundSync,
        subscribe,
        dispose: () => {
            listeners.clear();
            scope.dispose();
        }
    };
}

export const syncQueueService = createSyncQueueService();
