import { APP_ACTION_TYPES, appReducer, createInitialAppState } from '../core/app-reducer.js';
import { AppError, ERROR_CODES, failResult, normalizeError, okResult } from '../core/errors.js';
import { createLogger } from '../core/logger.js';
import { createStore, deepClone } from '../core/store.js';
import { createAppRepositories } from '../repositories/app-repositories.js';

const defaultLogger = createLogger('app-store');

/**
 * Cria o container central de estado e persistencia da aplicacao.
 * Coordena o Store previsivel (reducers puros) com os Repositorios de dados.
 *
 * @param {{
 *   storage?: import('../repositories/storage-repository.js').StorageDriver|Storage|null,
 *   referenceDate?: Date,
 *   logger?: ReturnType<typeof createLogger>
 * }} [options]
 */
export function createAppStateContainer(options = {}) {
    const logger = options.logger || defaultLogger;
    const persistedListeners = new Set();
    const repositories = createAppRepositories({
        storage: options.storage,
        referenceDate: options.referenceDate
    });

    const store = createStore({
        reducer: appReducer,
        initialState: createInitialAppState(),
        onError: (appError, meta) => {
            logger.error('Erro na camada de estado da aplicação.', {
                code: appError.code,
                phase: meta?.phase,
                actionType: meta?.action?.type,
                message: appError.message
            });
        }
    });

    function ensureInitialized() {
        const current = store.getState();
        if (current.meta.initialized) {
            return current;
        }

        const loaded = repositories.loadAll();
        if (loaded.errors.length > 0) {
            logger.warn('Recuperação automática executada ao carregar dados locais.', {
                codes: loaded.errors.map((err) => err.code)
            });
        }

        store.dispatch({
            type: APP_ACTION_TYPES.HYDRATE,
            bujo: loaded.bujo,
            plans: loaded.plans,
            moments: loaded.moments
        });

        if (loaded.errors.length > 0) {
            store.dispatch({
                type: APP_ACTION_TYPES.SET_ERROR,
                error: loaded.errors[0]
            });
        }

        return store.getState();
    }

    function getState() {
        return ensureInitialized();
    }

    /**
     * Despacha uma acao de dominio e persiste apenas a fatia alterada via repositorio.
     * Em caso de falha na persistencia, realiza rollback na fatia para manter consistencia.
     *
     * @param {'bujo'|'plans'|'moments'} sliceName
     * @param {{ type: string, [key: string]: any }} action
     */
    function dispatchSliceAction(sliceName, action) {
        ensureInitialized();
        const prevSlice = store.getState()[sliceName];
        const dispatchOutcome = store.dispatch(action);

        if (dispatchOutcome instanceof AppError) {
            return failResult(dispatchOutcome);
        }
        if (dispatchOutcome?.error) {
            return failResult(dispatchOutcome.error);
        }

        const nextSlice = store.getState()[sliceName];
        const repo = repositories[sliceName];
        let mutated = false;

        if (nextSlice !== prevSlice && repo) {
            const writeResult = repo.save(nextSlice);
            if (!writeResult.ok) {
                store.dispatch({
                    type: `${sliceName}/set`,
                    [sliceName]: deepClone(prevSlice)
                });
                store.dispatch({
                    type: APP_ACTION_TYPES.SET_ERROR,
                    error: writeResult.error
                });
                logger.error('Falha ao persistir alterações no repositório.', {
                    sliceName,
                    actionType: action?.type,
                    code: writeResult.error.code
                });
                return failResult(writeResult.error);
            }
            mutated = true;
        }

        if (store.getState().meta.lastError) {
            store.dispatch({ type: APP_ACTION_TYPES.CLEAR_ERROR });
        }

        if (mutated && action?.type !== `${sliceName}/set`) {
            const snapshot = store.getState();
            for (const listener of [...persistedListeners]) {
                try {
                    listener({ sliceName, action, state: snapshot });
                } catch {
                    // Isola falhas de ouvintes externos
                }
            }
        }

        return okResult(store.getState());
    }

    function resetSlice(sliceName) {
        ensureInitialized();
        const repo = repositories[sliceName];
        if (!repo) {
            return failResult(
                normalizeError(new Error(`Repositório desconhecido: ${sliceName}`), {
                    defaultCode: ERROR_CODES.STATE_ERROR
                })
            );
        }

        const resetResult = repo.reset();
        store.dispatch({
            type: `${sliceName}/set`,
            [sliceName]: deepClone(resetResult.data)
        });

        if (!resetResult.ok && resetResult.error) {
            store.dispatch({
                type: APP_ACTION_TYPES.SET_ERROR,
                error: resetResult.error
            });
            return failResult(resetResult.error);
        }

        return okResult(store.getState()[sliceName]);
    }

    function resetAll(referenceDate) {
        const result = repositories.resetAll(referenceDate);
        store.dispatch({
            type: APP_ACTION_TYPES.RESET_ALL,
            bujo: result.bujo,
            plans: result.plans,
            moments: result.moments
        });

        if (!result.ok && result.errors.length > 0) {
            store.dispatch({
                type: APP_ACTION_TYPES.SET_ERROR,
                error: result.errors[0]
            });
            return failResult(result.errors[0]);
        }

        return okResult(store.getState());
    }

    function clearError() {
        store.dispatch({ type: APP_ACTION_TYPES.CLEAR_ERROR });
    }

    function subscribe(listener, subOptions = {}) {
        ensureInitialized();
        return store.subscribe(listener, subOptions);
    }

    function select(selector, listener, subOptions = {}) {
        ensureInitialized();
        return store.select(selector, listener, subOptions);
    }

    function onPersistedMutation(listener, subOptions = {}) {
        if (typeof listener !== 'function') {
            return () => {};
        }
        if (subOptions.signal?.aborted) {
            return () => {};
        }
        persistedListeners.add(listener);
        const unsubscribe = () => {
            persistedListeners.delete(listener);
        };
        if (subOptions.signal) {
            subOptions.signal.addEventListener('abort', unsubscribe, { once: true });
        }
        return unsubscribe;
    }

    return {
        store,
        repositories,
        ensureInitialized,
        getState,
        dispatchSliceAction,
        resetSlice,
        resetAll,
        clearError,
        subscribe,
        select,
        onPersistedMutation
    };
}

export const appState = createAppStateContainer();
