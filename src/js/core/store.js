import { AppError, ERROR_CODES, normalizeError } from './errors.js';

const FORBIDDEN_CLONE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Cria copia profunda segura para estruturas de dados JSON-compativeis,
 * ignorando chaves perigosas de Prototype Pollution.
 *
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function deepClone(value) {
    if (value === null || typeof value !== 'object') {
        return value;
    }
    if (value instanceof Date) {
        return new Date(value.getTime());
    }
    if (Array.isArray(value)) {
        return value.map((item) => deepClone(item));
    }
    const copy = {};
    for (const [key, entry] of Object.entries(value)) {
        if (FORBIDDEN_CLONE_KEYS.has(key)) continue;
        copy[key] = deepClone(entry);
    }
    return copy;
}

/**
 * Combina reducers de fatias independentes em um unico reducer puro.
 *
 * @param {Record<string, (sliceState: any, action: { type: string }) => any>} reducersMap
 * @returns {(state: Record<string, any> | undefined, action: { type: string }) => Record<string, any>}
 */
export function combineReducers(reducersMap) {
    const entries = Object.entries(reducersMap);

    return function rootReducer(state = {}, action) {
        let hasChanged = false;
        const nextState = {};

        for (const [key, reducer] of entries) {
            const prevSlice = state ? state[key] : undefined;
            const nextSlice = reducer(prevSlice, action);
            nextState[key] = nextSlice;
            if (nextSlice !== prevSlice) {
                hasChanged = true;
            }
        }

        return hasChanged ? nextState : state;
    };
}

/**
 * Cria um container de estado previsivel e unidirecional em Vanilla JS.
 * Todas as mutacoes passam por dispatch(action) e reducers puros.
 *
 * @template S
 * @param {{
 *   reducer: (state: S, action: { type: string }) => S,
 *   initialState: S,
 *   onError?: (error: AppError, meta: { phase: string, action?: { type: string } }) => void
 * }} config
 */
export function createStore({ reducer, initialState, onError } = {}) {
    if (typeof reducer !== 'function') {
        throw new AppError(
            ERROR_CODES.STATE_ERROR,
            'Configuração inválida da camada de estado: reducer ausente.'
        );
    }

    let currentState = deepClone(initialState);
    const listeners = new Set();
    let isDispatching = false;

    function reportStoreError(error, phase, action) {
        const appError = normalizeError(error, {
            defaultCode: ERROR_CODES.STATE_ERROR,
            context: {
                phase,
                actionType: action?.type
            }
        });
        if (typeof onError === 'function') {
            onError(appError, { phase, action });
            return appError;
        }
        throw appError;
    }

    function getState() {
        return currentState;
    }

    function subscribe(listener, options = {}) {
        if (typeof listener !== 'function') {
            return () => {};
        }

        const signal = options?.signal;
        if (signal?.aborted) {
            return () => {};
        }

        listeners.add(listener);

        const unsubscribe = () => {
            listeners.delete(listener);
            if (signal) {
                signal.removeEventListener('abort', unsubscribe);
            }
        };

        if (signal) {
            signal.addEventListener('abort', unsubscribe, { once: true });
        }

        return unsubscribe;
    }

    function select(selector, listener, options = {}) {
        if (typeof selector !== 'function' || typeof listener !== 'function') {
            return () => {};
        }

        const equalityFn = typeof options.equalityFn === 'function' ? options.equalityFn : Object.is;
        let lastSelected = selector(currentState);

        if (options.fireImmediately) {
            listener(lastSelected, lastSelected, { type: 'store/init' });
        }

        return subscribe((nextState, prevState, action) => {
            const nextSelected = selector(nextState);
            if (!equalityFn(lastSelected, nextSelected)) {
                const prevSelected = lastSelected;
                lastSelected = nextSelected;
                listener(nextSelected, prevSelected, action);
            }
        }, options);
    }

    function dispatch(action) {
        if (!action || typeof action !== 'object' || typeof action.type !== 'string' || !action.type.trim()) {
            return reportStoreError(
                new AppError(ERROR_CODES.STATE_ERROR, 'Ação de estado inválida: informe um tipo válido.'),
                'validateAction',
                action
            );
        }

        if (isDispatching) {
            return reportStoreError(
                new AppError(ERROR_CODES.STATE_ERROR, 'Não é permitido disparar ações recursivamente dentro de um reducer.'),
                'reentrantDispatch',
                action
            );
        }

        const prevState = currentState;
        let nextState = prevState;

        isDispatching = true;
        try {
            nextState = reducer(prevState, action);
            currentState = nextState;
        } catch (error) {
            isDispatching = false;
            return {
                state: currentState,
                changed: false,
                action,
                error: reportStoreError(error, 'reducer', action)
            };
        }
        isDispatching = false;

        const changed = !Object.is(nextState, prevState);
        if (changed) {
            for (const listener of Array.from(listeners)) {
                try {
                    listener(nextState, prevState, action);
                } catch (error) {
                    const normalized = normalizeError(error, {
                        defaultCode: ERROR_CODES.STATE_ERROR,
                        context: { phase: 'subscriber', actionType: action.type }
                    });
                    if (typeof onError === 'function') {
                        onError(normalized, { phase: 'subscriber', action });
                    }
                }
            }
        }

        return {
            state: currentState,
            changed,
            action
        };
    }

    return {
        getState,
        dispatch,
        subscribe,
        select
    };
}
