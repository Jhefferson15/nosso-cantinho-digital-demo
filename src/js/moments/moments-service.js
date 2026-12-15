import { APP_ACTION_TYPES, appReducer, createInitialAppState } from '../core/app-reducer.js';
import { AppError, ERROR_CODES } from '../core/errors.js';
import { addMomentRecord, isValidMomentsList, sanitizeMomentsList, validateMomentsLimits } from '../core/moments-logic.js';
import { createStore } from '../core/store.js';
import { createEntityRepository, resolveStorageDriver } from '../repositories/storage-repository.js';
import { appState, createAppStateContainer } from '../services/app-store.js';
import { MOMENTS_STORAGE_KEY, createInitialMomentsData } from '../services/demo-seed.js';

function createCustomMomentsStateContainer({ storage, storageKey, initialMoments }) {
    const driver = resolveStorageDriver(storage);
    const seedFactory = initialMoments
        ? () => initialMoments.map((m) => ({ ...m, comments: [...(m.comments || [])] }))
        : createInitialMomentsData;

    const repo = createEntityRepository({
        key: storageKey || MOMENTS_STORAGE_KEY,
        driver,
        seedFactory,
        validate: isValidMomentsList,
        describeInvalid: (val) => validateMomentsLimits(val).error,
        sanitize: sanitizeMomentsList
    });

    const store = createStore({
        reducer: appReducer,
        initialState: createInitialAppState({
            moments: repo.read(),
            initialized: true
        })
    });

    return {
        getState: () => store.getState(),
        dispatchSliceAction: (sliceName, action) => {
            if (sliceName !== 'moments') return { ok: false };
            const prev = store.getState().moments;
            store.dispatch(action);
            const next = store.getState().moments;
            if (next !== prev) {
                const writeRes = repo.save(next);
                if (!writeRes.ok) {
                    store.dispatch({ type: 'moments/set', moments: prev });
                    return writeRes;
                }
            }
            return { ok: true, data: store.getState() };
        },
        resetSlice: () => {
            const resetRes = repo.reset();
            store.dispatch({ type: 'moments/set', moments: resetRes.data });
            return { ok: resetRes.ok, data: store.getState().moments };
        },
        select: (selector, listener, opts) => store.select(selector, listener, opts)
    };
}

export class MomentsService {
    /**
     * @param {{
     *   stateContainer?: ReturnType<typeof createAppStateContainer>,
     *   storage?: Storage|null,
     *   storageKey?: string,
     *   initialMoments?: Array<object>
     * }} [options]
     */
    constructor(options = {}) {
        if (options.stateContainer) {
            this.stateContainer = options.stateContainer;
        } else if (options.storageKey !== undefined || options.initialMoments !== undefined) {
            this.stateContainer = createCustomMomentsStateContainer(options);
        } else if (options.storage !== undefined) {
            this.stateContainer = createAppStateContainer({ storage: options.storage });
        } else {
            this.stateContainer = appState;
        }
        this._nextId = 0;
        this._handleRefs = new Map();
        this._lastError = null;
    }

    getLastError() {
        return this._lastError;
    }

    _syncHandle(momentId, updated) {
        const handle = this._handleRefs.get(momentId);
        if (handle && updated) {
            handle.likes = updated.likes;
            handle.comments = [...updated.comments];
        }
        return handle || updated || null;
    }

    loadMoments() {
        return this.getMoments();
    }

    getMoments() {
        return this.stateContainer.getState().moments;
    }

    addMoment(imageUrl, caption = '') {
        this._lastError = null;
        const now = Date.now();
        this._nextId = Math.max(this._nextId + 1, now);
        const id = this._nextId;

        const preview = addMomentRecord(this.getMoments(), { id, imageUrl, caption });
        if (!preview.ok) {
            this._lastError = new AppError(ERROR_CODES.VALIDATION_ERROR, preview.error);
            return null;
        }

        const res = this.stateContainer.dispatchSliceAction('moments', {
            type: 'moments/add',
            id,
            imageUrl,
            caption
        });
        if (!res.ok) {
            this._lastError = res.error || null;
            return null;
        }

        const stored = this.getMoments().find((m) => m.id === id);
        if (!stored) return null;

        const handle = { ...stored, comments: [...stored.comments] };
        this._handleRefs.set(id, handle);
        return handle;
    }

    addLike(momentId) {
        const exists = this.getMoments().some((m) => m.id === momentId);
        if (!exists) return null;

        const res = this.stateContainer.dispatchSliceAction('moments', {
            type: 'moments/like',
            momentId
        });
        if (!res.ok) return null;

        const updated = this.getMoments().find((m) => m.id === momentId) || null;
        return this._syncHandle(momentId, updated);
    }

    addComment(momentId, commentText) {
        const cleanComment = typeof commentText === 'string' ? commentText.trim() : '';
        if (!cleanComment) return null;

        const exists = this.getMoments().some((m) => m.id === momentId);
        if (!exists) return null;

        const res = this.stateContainer.dispatchSliceAction('moments', {
            type: 'moments/comment',
            momentId,
            commentText: cleanComment
        });
        if (!res.ok) return null;

        const updated = this.getMoments().find((m) => m.id === momentId) || null;
        return this._syncHandle(momentId, updated);
    }

    reset() {
        this._handleRefs.clear();
        this.stateContainer.resetSlice('moments');
        return this.getMoments();
    }

    subscribe(listener, options = {}) {
        return this.stateContainer.select((state) => state.moments, listener, options);
    }
}

export const momentsService = new MomentsService();
