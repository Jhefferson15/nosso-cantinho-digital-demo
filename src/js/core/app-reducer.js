import { bujoReducer, normalizeBujoState } from './bujo-logic.js';
import { momentsReducer, sanitizeMomentsList } from './moments-logic.js';
import { plansReducer } from './plans-logic.js';

export const APP_ACTION_TYPES = Object.freeze({
    HYDRATE: 'app/hydrate',
    RESET_ALL: 'app/resetAll',
    SET_ERROR: 'app/setError',
    CLEAR_ERROR: 'app/clearError'
});

/**
 * Cria o estado inicial normalizado da aplicacao.
 *
 * @param {{ bujo?: object, plans?: Array<object>, moments?: Array<object> }} [initial]
 * @returns {{
 *   bujo: object,
 *   plans: Array<object>,
 *   moments: Array<object>,
 *   meta: { initialized: boolean, lastActionType: string|null, lastError: object|null }
 * }}
 */
export function createInitialAppState(initial = {}) {
    return {
        bujo: normalizeBujoState(initial.bujo),
        plans: Array.isArray(initial.plans) ? initial.plans : [],
        moments: sanitizeMomentsList(initial.moments),
        meta: {
            initialized: Boolean(initial.initialized),
            lastActionType: null,
            lastError: null
        }
    };
}

/**
 * Reducer raiz previsivel da aplicacao combinando os dominios bujo, plans, moments e meta.
 *
 * @param {ReturnType<typeof createInitialAppState>} state
 * @param {{ type: string, [key: string]: any }} action
 */
export function appReducer(state = createInitialAppState(), action = {}) {
    if (!action || typeof action.type !== 'string') {
        return state;
    }

    if (action.type === APP_ACTION_TYPES.HYDRATE) {
        return {
            bujo: normalizeBujoState(action.bujo),
            plans: Array.isArray(action.plans) ? action.plans : state.plans,
            moments: sanitizeMomentsList(action.moments),
            meta: {
                initialized: true,
                lastActionType: action.type,
                lastError: null
            }
        };
    }

    if (action.type === APP_ACTION_TYPES.RESET_ALL) {
        return {
            bujo: normalizeBujoState(action.bujo),
            plans: Array.isArray(action.plans) ? action.plans : [],
            moments: sanitizeMomentsList(action.moments),
            meta: {
                initialized: true,
                lastActionType: action.type,
                lastError: null
            }
        };
    }

    if (action.type === APP_ACTION_TYPES.SET_ERROR) {
        return {
            ...state,
            meta: {
                ...state.meta,
                lastActionType: action.type,
                lastError: action.error || null
            }
        };
    }

    if (action.type === APP_ACTION_TYPES.CLEAR_ERROR) {
        if (!state.meta.lastError) {
            return state;
        }
        return {
            ...state,
            meta: {
                ...state.meta,
                lastActionType: action.type,
                lastError: null
            }
        };
    }

    const nextBujo = bujoReducer(state.bujo, action);
    const nextPlans = plansReducer(state.plans, action);
    const nextMoments = momentsReducer(state.moments, action);

    const domainChanged =
        nextBujo !== state.bujo ||
        nextPlans !== state.plans ||
        nextMoments !== state.moments;

    if (!domainChanged) {
        return state;
    }

    return {
        bujo: nextBujo,
        plans: nextPlans,
        moments: nextMoments,
        meta: {
            ...state.meta,
            initialized: true,
            lastActionType: action.type
        }
    };
}
