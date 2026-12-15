import {
    addBujoCollection,
    addBujoCollectionItem,
    addBujoHabit,
    addBujoTransaction,
    addDailyLogEntry,
    deleteBujoCollection,
    deleteBujoCollectionItem,
    deleteBujoTransaction,
    setBujoGratitude,
    setBujoMood,
    setFutureLogEntry,
    toggleBujoHabitDay,
    toggleDailyLogEntry,
    updateBujoUserName
} from '../core/bujo-logic.js';
import { AppError, ERROR_CODES, okResult } from '../core/errors.js';
import { appState } from './app-store.js';

/**
 * Cria servico de aplicacao do Bullet Journal desacoplado de DOM e localStorage.
 *
 * @param {ReturnType<typeof import('./app-store.js').createAppStateContainer>} [stateContainer]
 */
export function createBujoService(stateContainer = appState) {
    function getState() {
        return stateContainer.getState().bujo;
    }

    function getUserName() {
        return getState().user?.name || 'Visitante Demo';
    }

    function applyValidated(checkFn, action) {
        const current = getState();
        const preview = checkFn(current);
        if (!preview.ok) {
            return {
                ok: false,
                error: new AppError(ERROR_CODES.VALIDATION_ERROR, preview.error)
            };
        }
        const persisted = stateContainer.dispatchSliceAction('bujo', action);
        if (!persisted.ok) {
            return persisted;
        }
        return okResult(persisted.data.bujo);
    }

    function setUserName(name) {
        return applyValidated(
            (state) => updateBujoUserName(state, name),
            { type: 'bujo/setUserName', name }
        );
    }

    function addLogEntry(dateKey, entryType, text) {
        return applyValidated(
            (state) => addDailyLogEntry(state, dateKey, entryType, text),
            { type: 'bujo/addLogEntry', dateKey, entryType, text }
        );
    }

    function toggleLogEntry(dateKey, index) {
        return applyValidated(
            (state) => toggleDailyLogEntry(state, dateKey, index),
            { type: 'bujo/toggleLogEntry', dateKey, index }
        );
    }

    function saveFutureLog(monthKey, text) {
        return applyValidated(
            (state) => setFutureLogEntry(state, monthKey, text),
            { type: 'bujo/setFutureLog', monthKey, text }
        );
    }

    function addCollection(name) {
        return applyValidated(
            (state) => addBujoCollection(state.collections, name),
            { type: 'bujo/addCollection', name }
        );
    }

    function deleteCollection(name) {
        return applyValidated(
            (state) => deleteBujoCollection(state, name),
            { type: 'bujo/deleteCollection', name }
        );
    }

    function addCollectionItem(collectionName, item) {
        return applyValidated(
            (state) => addBujoCollectionItem(state, collectionName, item),
            { type: 'bujo/addCollectionItem', collectionName, item }
        );
    }

    function deleteCollectionItem(collectionName, index) {
        return applyValidated(
            (state) => deleteBujoCollectionItem(state, collectionName, index),
            { type: 'bujo/deleteCollectionItem', collectionName, index }
        );
    }

    function addHabit(monthKey, name, year, monthIndex) {
        return applyValidated(
            (state) => addBujoHabit(state, monthKey, name, year, monthIndex),
            { type: 'bujo/addHabit', monthKey, name, year, monthIndex }
        );
    }

    function toggleHabitDay(monthKey, habitName, dayIndex) {
        return applyValidated(
            (state) => toggleBujoHabitDay(state, monthKey, habitName, dayIndex),
            { type: 'bujo/toggleHabitDay', monthKey, habitName, dayIndex }
        );
    }

    function addTransaction(monthKey, description, amount, transactionType) {
        return applyValidated(
            (state) => addBujoTransaction(state, monthKey, description, amount, transactionType),
            { type: 'bujo/addTransaction', monthKey, description, amount, transactionType }
        );
    }

    function deleteTransaction(monthKey, index) {
        return applyValidated(
            (state) => deleteBujoTransaction(state, monthKey, index),
            { type: 'bujo/deleteTransaction', monthKey, index }
        );
    }

    function setMood(dateKey, mood) {
        return applyValidated(
            (state) => setBujoMood(state, dateKey, mood),
            { type: 'bujo/setMood', dateKey, mood }
        );
    }

    function setGratitude(dateKey, items) {
        return applyValidated(
            (state) => setBujoGratitude(state, dateKey, items),
            { type: 'bujo/setGratitude', dateKey, items }
        );
    }

    function reset() {
        return stateContainer.resetSlice('bujo');
    }

    function subscribe(listener, options = {}) {
        return stateContainer.select((state) => state.bujo, listener, options);
    }

    return {
        getState,
        getUserName,
        setUserName,
        addLogEntry,
        toggleLogEntry,
        saveFutureLog,
        addCollection,
        deleteCollection,
        addCollectionItem,
        deleteCollectionItem,
        addHabit,
        toggleHabitDay,
        addTransaction,
        deleteTransaction,
        setMood,
        setGratitude,
        reset,
        subscribe
    };
}

export const bujoService = createBujoService();
