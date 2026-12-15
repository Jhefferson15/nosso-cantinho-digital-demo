import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { APP_ACTION_TYPES, appReducer, createInitialAppState } from '../src/js/core/app-reducer.js';
import {
    addBujoCollectionItem,
    addDailyLogEntry,
    bujoReducer,
    deleteBujoCollection,
    deleteBujoTransaction,
    toggleDailyLogEntry
} from '../src/js/core/bujo-logic.js';
import { AppError, ERROR_CODES } from '../src/js/core/errors.js';
import {
    addMomentRecord,
    commentOnMomentInList,
    likeMomentInList,
    momentsReducer
} from '../src/js/core/moments-logic.js';
import {
    addPlanItem,
    addPlanSubtask,
    deletePlanItem,
    deletePlanSubtask,
    editPlanItem,
    plansReducer
} from '../src/js/core/plans-logic.js';
import { combineReducers, createStore, deepClone } from '../src/js/core/store.js';

describe('camada de estado previsivel (Store e Reducers)', () => {
    it('cria store com estado inicial clonado, dispatch unidirecional e select com AbortSignal', () => {
        const initialSource = { count: 0, label: 'demo', nested: { flag: true } };
        const store = createStore({
            initialState: initialSource,
            reducer: combineReducers({
                count: (state = 0, action) => (action.type === 'inc' ? state + 1 : state),
                label: (state = 'demo', action) => (action.type === 'rename' ? action.value : state),
                nested: (state = { flag: true }) => state
            })
        });

        initialSource.nested.flag = false;
        assert.equal(store.getState().nested.flag, true);

        const controller = new AbortController();
        const observedCounts = [];
        store.select(
            (s) => s.count,
            (next) => observedCounts.push(next),
            { signal: controller.signal, fireImmediately: true }
        );

        assert.deepEqual(observedCounts, [0]);

        store.dispatch({ type: 'rename', value: 'novo' });
        assert.deepEqual(observedCounts, [0]);

        store.dispatch({ type: 'inc' });
        assert.deepEqual(observedCounts, [0, 1]);

        controller.abort();
        store.dispatch({ type: 'inc' });
        assert.equal(store.getState().count, 2);
        assert.deepEqual(observedCounts, [0, 1]);
    });

    it('rejeita acoes invalidas, evita dispatch reentrante e isola falhas de listeners', () => {
        const errors = [];
        const store = createStore({
            initialState: { value: 1 },
            reducer: (state, action) => {
                if (action.type === 'reentrant') {
                    store.dispatch({ type: 'noop' });
                }
                if (action.type === 'set') {
                    return { value: action.value };
                }
                return state;
            },
            onError: (err) => errors.push(err)
        });

        store.dispatch(null);
        assert.equal(errors[0].code, ERROR_CODES.STATE_ERROR);

        let healthyListenerHits = 0;
        store.subscribe(() => {
            throw new Error('Falha no listener');
        });
        store.subscribe(() => {
            healthyListenerHits += 1;
        });

        store.dispatch({ type: 'set', value: 2 });
        assert.equal(store.getState().value, 2);
        assert.equal(healthyListenerHits, 1);
        assert.equal(errors.length, 2);

        store.dispatch({ type: 'reentrant' });
        assert.equal(errors.length, 3);
    });

    it('mantem imutabilidade no dominio Bujo e reduz acoes do Bullet Journal', () => {
        const base = {
            user: { name: 'Visitante Demo' },
            collections: { Livros: ['Duna'] },
            monthlyLogs: {},
            habits: {},
            finances: { '2026-10': [{ description: 'Item', amount: 10, type: 'expense' }] },
            futureLog: {}
        };
        const snapshot = deepClone(base);

        const logRes = addDailyLogEntry(base, '2026-10-12', '• Tarefa', '  Estudar arquitetura  ');
        assert.equal(logRes.ok, true);
        assert.deepEqual(base, snapshot);

        const toggledLog = toggleDailyLogEntry(logRes.state, '2026-10-12', 0);
        assert.equal(toggledLog.ok, true);
        assert.equal(toggledLog.state.monthlyLogs['2026-10-12'][0].completed, true);

        assert.equal(addBujoCollectionItem(base, 'Inexistente', 'X').ok, false);
        const withItem = addBujoCollectionItem(base, 'Livros', 'Neuromancer');
        assert.deepEqual(withItem.state.collections.Livros, ['Duna', 'Neuromancer']);

        const deletedCol = deleteBujoCollection(withItem.state, 'Livros');
        assert.equal(Object.hasOwn(deletedCol.state.collections, 'Livros'), false);

        const deletedTrx = deleteBujoTransaction(base, '2026-10', 0);
        assert.deepEqual(deletedTrx.state.finances['2026-10'], []);

        let reduced = bujoReducer(base, {
            type: 'bujo/addHabit',
            monthKey: '2026-10',
            name: 'Leitura',
            year: 2026,
            monthIndex: 9
        });
        assert.equal(reduced.habits['2026-10'].Leitura.length, 31);

        reduced = bujoReducer(reduced, {
            type: 'bujo/toggleHabitDay',
            monthKey: '2026-10',
            habitName: 'Leitura',
            dayIndex: 0
        });
        assert.equal(reduced.habits['2026-10'].Leitura[0], true);

        const withMood = bujoReducer(reduced, {
            type: 'bujo/setMood',
            dateKey: '2026-10-12',
            mood: 3
        });
        assert.equal(withMood.moods['2026-10-12'], 3);
        assert.equal(reduced.moods['2026-10-12'], undefined);

        const withGratitude = bujoReducer(withMood, {
            type: 'bujo/setGratitude',
            dateKey: '2026-10-12',
            items: ['Cafe quente', 'Pausa no parque', '']
        });
        assert.deepEqual(withGratitude.gratitude['2026-10-12'], ['Cafe quente', 'Pausa no parque', '']);
        assert.equal(withMood.gratitude['2026-10-12'], undefined);
    });

    it('executa operacoes imutaveis no dominio Plans e Moments via reducers puros', () => {
        const added = addPlanItem([], 'Novo objetivo', '2026-12-31', 100);
        assert.equal(added.ok, true);
        assert.equal(added.plans.length, 1);

        const edited = editPlanItem(added.plans, 100, 'Objetivo revisado');
        assert.equal(edited.plans[0].text, 'Objetivo revisado');

        const withSub = addPlanSubtask(edited.plans, 100, 'Primeira etapa', 200);
        assert.equal(withSub.plans[0].subtasks.length, 1);

        let reducedPlans = plansReducer(withSub.plans, {
            type: 'plans/toggleSubtask',
            planId: 100,
            subtaskId: 200
        });
        assert.equal(reducedPlans[0].completed, true);

        const delSub = deletePlanSubtask(reducedPlans, 100, 200);
        assert.equal(delSub.plans[0].subtasks.length, 0);

        const delPlan = deletePlanItem(delSub.plans, 100);
        assert.equal(delPlan.plans.length, 0);

        const momentAdded = addMomentRecord([], {
            id: 1,
            imageUrl: 'javascript:alert(1)',
            caption: 'Bloqueado'
        });
        assert.equal(momentAdded.ok, false);

        let moments = momentsReducer([], {
            type: 'moments/add',
            id: 1,
            imageUrl: './assets/img/momentos/momento-1.webp',
            caption: '  Cafe  '
        });
        assert.equal(moments.length, 1);
        assert.equal(moments[0].caption, 'Cafe');

        const liked = likeMomentInList(moments, 1);
        assert.equal(liked.moment.likes, 1);

        const commented = commentOnMomentInList(liked.moments, 1, '  Bom dia!  ');
        assert.deepEqual(commented.moment.comments, ['Bom dia!']);
    });

    it('gerencia hidratacao, reset e registro de erro no appReducer', () => {
        let state = createInitialAppState();
        assert.equal(state.meta.initialized, false);

        state = appReducer(state, null);
        assert.equal(state.meta.initialized, false);

        state = appReducer(state, { type: APP_ACTION_TYPES.CLEAR_ERROR });
        assert.equal(state.meta.lastError, null);

        state = appReducer(state, {
            type: APP_ACTION_TYPES.HYDRATE,
            bujo: {
                user: { name: 'Ana Demo' },
                moods: { '2026-12-14': 4 },
                gratitude: { '2026-12-14': ['Cafe tranquilo', '', ''] }
            },
            plans: [{ id: 1, text: 'Plano A', completed: false, subtasks: [] }],
            moments: [{ id: 1, imageUrl: './assets/img/momentos/momento-1.webp', caption: 'Foto', likes: 0, comments: [] }]
        });
        assert.equal(state.meta.initialized, true);
        assert.equal(state.bujo.user.name, 'Ana Demo');
        assert.equal(state.bujo.moods['2026-12-14'], 4);
        assert.deepEqual(state.bujo.gratitude['2026-12-14'], ['Cafe tranquilo', '', '']);

        // Hidratacao com payload antigo (sem moods e gratitude) normaliza sem perder consistencia
        state = appReducer(state, {
            type: APP_ACTION_TYPES.HYDRATE,
            bujo: { user: { name: 'Backup Legado' }, collections: { Notas: ['Item 1'] } },
            plans: 'nao-array',
            moments: []
        });
        assert.equal(state.plans.length, 1);
        assert.equal(state.bujo.user.name, 'Backup Legado');
        assert.deepEqual(state.bujo.moods, {});
        assert.deepEqual(state.bujo.gratitude, {});

        const err = new AppError(ERROR_CODES.STORAGE_WRITE_ERROR);
        state = appReducer(state, { type: APP_ACTION_TYPES.SET_ERROR, error: err });
        assert.equal(state.meta.lastError.code, ERROR_CODES.STORAGE_WRITE_ERROR);

        state = appReducer(state, { type: APP_ACTION_TYPES.CLEAR_ERROR });
        assert.equal(state.meta.lastError, null);

        const unchanged = appReducer(state, { type: 'app/acaoInexistente' });
        assert.equal(unchanged, state);

        const resetState = appReducer(state, {
            type: APP_ACTION_TYPES.RESET_ALL,
            bujo: { user: { name: 'Visitante Demo' } },
            plans: null,
            moments: []
        });
        assert.equal(resetState.meta.lastActionType, APP_ACTION_TYPES.RESET_ALL);
        assert.deepEqual(resetState.plans, []);
    });

    it('cobre casos de borda do Store (Date clone, reducer ausente, excecoes e equalityFn) e momentsReducer', () => {
        const refDate = new Date(2026, 4, 10, 12, 0, 0);
        const clonedDate = deepClone(refDate);
        assert.ok(clonedDate instanceof Date);
        assert.notEqual(clonedDate, refDate);
        assert.equal(clonedDate.getTime(), refDate.getTime());

        assert.throws(() => createStore({}), (err) => err.code === ERROR_CODES.STATE_ERROR);

        const root = combineReducers({
            a: (s = 1, act) => (act.type === 'inc' ? s + 1 : s)
        });
        const s0 = { a: 1 };
        assert.equal(root(s0, { type: 'noop' }), s0);

        const rawStore = createStore({
            initialState: { obj: { x: 1 } },
            reducer: (s, a) => {
                if (a.type === 'boom') throw new Error('Falha no reducer');
                if (a.type === 'x') return { obj: { x: a.value } };
                return s;
            }
        });
        assert.throws(() => rawStore.dispatch(null), (err) => err.code === ERROR_CODES.STATE_ERROR);

        const abortedCtrl = new AbortController();
        abortedCtrl.abort();
        const unsubNonFn = rawStore.subscribe('not-fn');
        const unsubAborted = rawStore.subscribe(() => {}, { signal: abortedCtrl.signal });
        const unsubBadSelect = rawStore.select('not-fn', () => {});
        unsubNonFn();
        unsubAborted();
        unsubBadSelect();

        const selected = [];
        const unsubSelect = rawStore.select(
            (s) => s.obj,
            (next) => selected.push(next.x),
            { equalityFn: (a, b) => a.x === b.x }
        );
        rawStore.dispatch({ type: 'x', value: 1 });
        rawStore.dispatch({ type: 'x', value: 2 });
        assert.deepEqual(selected, [2]);
        unsubSelect();

        rawStore.subscribe(() => {
            throw new Error('Falha sem onError');
        });
        rawStore.dispatch({ type: 'x', value: 3 });
        assert.equal(rawStore.getState().obj.x, 3);
        assert.throws(() => rawStore.dispatch({ type: 'boom' }), (err) => err.code === ERROR_CODES.STATE_ERROR);

        // momentsReducer caminhos completos
        let moments = momentsReducer(undefined, {
            type: 'moments/set',
            moments: [
                { id: 1, imageUrl: './assets/img/momentos/momento-1.webp', caption: 'Inicial', likes: -3, comments: ['  Ok  ', ''] },
                { id: 2, imageUrl: 'javascript:alert(1)', caption: 'Bloqueado' }
            ]
        });
        assert.equal(moments.length, 1);
        assert.equal(moments[0].likes, 0);
        assert.deepEqual(moments[0].comments, ['Ok']);

        const afterBadAdd = momentsReducer(moments, { type: 'moments/add', id: 2, imageUrl: 'javascript:alert(1)', caption: 'X' });
        assert.equal(afterBadAdd, moments);

        moments = momentsReducer(moments, { type: 'moments/like', momentId: 1 });
        assert.equal(moments[0].likes, 1);
        assert.equal(momentsReducer(moments, { type: 'moments/like', momentId: 999 }), moments);

        moments = momentsReducer(moments, { type: 'moments/comment', momentId: 1, commentText: 'Nota 1' });
        assert.deepEqual(moments[0].comments, ['Ok', 'Nota 1']);
        assert.equal(momentsReducer(moments, { type: 'moments/comment', momentId: 1, commentText: '   ' }), moments);
        assert.equal(momentsReducer(moments, { type: 'moments/comment', momentId: 999, commentText: 'Oi' }), moments);
        assert.equal(momentsReducer(moments, { type: 'moments/unknown' }), moments);
    });
});
