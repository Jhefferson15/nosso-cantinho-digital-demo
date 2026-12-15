import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    BUJO_ENTRY_TYPES,
    BUJO_GRATITUDE_LIMITS,
    BUJO_MOOD_OPTIONS,
    addBujoCollection,
    addBujoCollectionItem,
    addBujoHabit,
    addBujoTransaction,
    addDailyLogEntry,
    buildFinanceSeries,
    bujoReducer,
    calculateHabitCompletion,
    calculateMonthlyFinances,
    createHabitTrackerArray,
    deleteBujoCollection,
    deleteBujoCollectionItem,
    deleteBujoTransaction,
    formatCurrencyBRL,
    getDayKey,
    getLastNMonths,
    getMonthKey,
    isValidBujoState,
    isValidDayKey,
    normalizeBujoState,
    normalizeGratitudeItems,
    sanitizeGratitudeItemText,
    setBujoGratitude,
    setBujoMood,
    setFutureLogEntry,
    summarizeMonthlyHabits,
    summarizeMonthlyMoods,
    toggleBujoHabitDay,
    toggleDailyLogEntry,
    toggleHabitDay,
    updateBujoUserName,
    validateDailyLogEntry,
    validateTransaction
} from '../src/js/core/bujo-logic.js';

describe('bujo-logic', () => {
    it('formata chaves mensais e diarias corretamente', () => {
        const ref = new Date(2026, 2, 7); // 7 de marco de 2026
        assert.equal(getMonthKey(ref), '2026-03');
        assert.equal(getDayKey(ref), '2026-03-07');
        assert.equal(getLastNMonths(ref, 0).length, 0);
        assert.equal(getLastNMonths(ref).length, 6);
    });

    it('formata moeda brasileira com fallback seguro para valores nao finitos', () => {
        assert.match(formatCurrencyBRL(1234.5), /1\.234,50/);
        assert.match(formatCurrencyBRL(Number.NaN), /0,00/);
        assert.match(formatCurrencyBRL(Number.POSITIVE_INFINITY), /0,00/);
    });

    it('calcula receitas, despesas e saldo mensal', () => {
        const summary = calculateMonthlyFinances([
            { type: 'income', amount: 3000.5 },
            { type: 'expense', amount: 1200.25 },
            { type: 'expense', amount: 300.25 },
            { type: 'income', amount: -50 }, // invalido, ignorado
            null,
            { type: 'unknown', amount: 999 }
        ]);

        assert.deepEqual(summary, {
            totalIncome: 3000.5,
            totalExpenses: 1500.5,
            balance: 1500
        });
    });

    it('valida entradas de transacoes financeiras', () => {
        assert.equal(validateTransaction('', 100, 'income').valid, false);
        assert.equal(validateTransaction(null, 100, 'income').valid, false);
        assert.equal(validateTransaction('Cafe', 0, 'expense').valid, false);
        assert.equal(validateTransaction('Cafe', 'abc', 'expense').valid, false);
        assert.equal(validateTransaction('Cafe', Number.POSITIVE_INFINITY, 'expense').valid, false);
        assert.equal(validateTransaction('Cafe', 10, 'other').valid, false);

        const valid = validateTransaction('  Mercado ', '125.456', 'expense');
        assert.equal(valid.valid, true);
        assert.deepEqual(valid.transaction, {
            description: 'Mercado',
            amount: 125.46,
            type: 'expense'
        });
    });

    it('monta serie financeira dos ultimos N meses atravessando virada de ano', () => {
        const ref = new Date(2026, 1, 10); // Fevereiro de 2026
        const finances = {
            '2025-12': [{ type: 'income', amount: 1000 }],
            '2026-01': [{ type: 'income', amount: 2000 }, { type: 'expense', amount: 500 }],
            '2026-02': [{ type: 'expense', amount: 200 }]
        };

        const series = buildFinanceSeries(finances, ref, 3);
        assert.deepEqual(series.keys, ['2025-12', '2026-01', '2026-02']);
        assert.deepEqual(series.balances, [1000, 1500, -200]);
        assert.equal(series.labels.length, 3);

        const emptySeries = buildFinanceSeries(null, ref, 2);
        assert.deepEqual(emptySeries.balances, [0, 0]);
    });

    it('cria grade de habitos com numero exato de dias (incluindo ano bissexto)', () => {
        assert.equal(createHabitTrackerArray(2024, 1).length, 29);
        assert.equal(createHabitTrackerArray(2026, 1).length, 28);
        assert.equal(createHabitTrackerArray(2026, 3).length, 30);
        assert.equal(createHabitTrackerArray(2026, 0).length, 31);
    });

    it('alterna dias de habito respeitando limites e calcula resumo mensal', () => {
        const days = [true, false, false, true];
        const toggled = toggleHabitDay(days, 1);
        assert.deepEqual(toggled, [true, true, false, true]);
        assert.deepEqual(toggleHabitDay(days, -1), days);
        assert.deepEqual(toggleHabitDay(days, 99), days);
        assert.deepEqual(toggleHabitDay(null, 0), []);

        assert.deepEqual(calculateHabitCompletion([]), { completed: 0, total: 0, percentage: 0 });
        assert.deepEqual(calculateHabitCompletion(null), { completed: 0, total: 0, percentage: 0 });
        assert.deepEqual(calculateHabitCompletion(toggled), {
            completed: 3,
            total: 4,
            percentage: 75
        });

        const summary = summarizeMonthlyHabits({
            Leitura: [true, true, false, false],
            Corrida: [true, false, false, false]
        });
        assert.deepEqual(summary, [
            { name: 'Leitura', completed: 2, total: 4, percentage: 50 },
            { name: 'Corrida', completed: 1, total: 4, percentage: 25 }
        ]);
        assert.deepEqual(summarizeMonthlyHabits(null), []);
    });

    it('adiciona colecoes evitando duplicatas e nomes vazios', () => {
        const base = { Livros: ['Duna'] };
        assert.equal(addBujoCollection(base, '   ').ok, false);
        assert.equal(addBujoCollection(base, 'Livros').ok, false);
        assert.equal(addBujoCollection(null, 'Filmes').ok, true);

        const result = addBujoCollection(base, 'Filmes');
        assert.equal(result.ok, true);
        assert.deepEqual(result.collections, {
            Livros: ['Duna'],
            Filmes: []
        });
        assert.equal(Object.prototype.hasOwnProperty.call(base, 'Filmes'), false);
    });

    it('valida e normaliza estado completo do Bullet Journal descartando estruturas invalidas', () => {
        assert.equal(isValidBujoState(null), false);
        assert.equal(isValidBujoState([]), false);
        assert.equal(isValidBujoState({}), true);

        const normalized = normalizeBujoState({
            user: { name: '  Visitante Teste  ' },
            collections: {
                '  ': ['x'],
                constructor: ['bad'],
                Leitura: ['  Livro A ', '', 42]
            },
            monthlyLogs: {
                '2026-13': [{ text: 'invalido' }],
                '2026-05-01': [
                    { type: 'invalido', text: '  Tarefa normalizada ', completed: 1 },
                    { type: BUJO_ENTRY_TYPES[2], text: '   ' },
                    null
                ]
            },
            habits: {
                invalido: {},
                '2026-05': {
                    '': [true],
                    Agua: new Array(40).fill(1)
                }
            },
            finances: {
                '2026-05': [
                    { description: '  Bonus ', amount: 150.556, type: 'income' },
                    { description: 'Zero', amount: 0, type: 'expense' },
                    { description: 'Tipo errado', amount: 10, type: 'transfer' }
                ]
            },
            futureLog: {
                '2026-06': 'Meta junho',
                badKey: 'ignorado',
                '2026-07': 123
            },
            moods: {
                '2026-05-01': 4,
                '2026-05-02': 1,
                '2026-02-30': 4,
                '2026-05-03': 9,
                '2026-05-04': '4',
                '2026-05-05': true,
                __proto__: 4
            },
            gratitude: {
                '2026-05-01': ['  Cafe\u0000 bom  ', 'Sol', 'Leitura', 'Quarto descartado'],
                '2026-05-02': ['   ', '', ''],
                '2026-02-30': ['Data invalida'],
                '2026-05-03': 'nao-array'
            }
        });

        assert.equal(normalized.user.name, 'Visitante Teste');
        assert.deepEqual(normalized.collections, { Leitura: ['Livro A'] });
        assert.deepEqual(normalized.monthlyLogs, {
            '2026-05-01': [{ type: BUJO_ENTRY_TYPES[0], text: 'Tarefa normalizada', completed: true }]
        });
        assert.equal(normalized.habits['2026-05'].Agua.length, 31);
        assert.deepEqual(normalized.finances['2026-05'], [
            { description: 'Bonus', amount: 150.56, type: 'income' }
        ]);
        assert.deepEqual(normalized.futureLog, { '2026-06': 'Meta junho' });
        assert.deepEqual(normalized.moods, { '2026-05-01': 4, '2026-05-02': 1 });
        assert.deepEqual(normalized.gratitude, {
            '2026-05-01': ['Cafe  bom', 'Sol', 'Leitura']
        });

        // Compatibilidade retroativa com backups antigos sem moods e gratitude
        const legacyNormalized = normalizeBujoState({
            user: { name: 'Backup Antigo' },
            collections: { Filmes: ['Interestelar'] },
            monthlyLogs: { '2026-05-01': [{ type: BUJO_ENTRY_TYPES[0], text: 'Revisar', completed: false }] },
            habits: {},
            finances: {},
            futureLog: { '2026-05': 'Meta' }
        });
        assert.deepEqual(legacyNormalized.moods, {});
        assert.deepEqual(legacyNormalized.gratitude, {});
        assert.deepEqual(legacyNormalized.collections, { Filmes: ['Interestelar'] });
    });

    it('executa todas as regras de mutacao e acoes do bujoReducer sem mutar entrada', () => {
        assert.equal(validateDailyLogEntry(BUJO_ENTRY_TYPES[0], '   ').ok, false);
        assert.equal(validateDailyLogEntry('desconhecido', 'Item').entry.type, BUJO_ENTRY_TYPES[0]);

        let state = normalizeBujoState({});
        assert.equal(addDailyLogEntry(state, '__proto__', BUJO_ENTRY_TYPES[0], 'X').ok, false);
        assert.equal(toggleDailyLogEntry(state, '2026-05-01', 0).ok, false);
        assert.equal(setFutureLogEntry(state, 'invalido', 'Meta').ok, false);
        assert.equal(deleteBujoCollection(state, 'Inexistente').ok, false);
        assert.equal(addBujoCollectionItem(state, 'Inexistente', 'Item').ok, false);
        assert.equal(deleteBujoCollectionItem(state, 'Inexistente', 0).ok, false);
        assert.equal(addBujoHabit(state, 'invalido', 'Correr', 2026, 4).ok, false);
        assert.equal(addBujoHabit(state, '2026-05', '   ', 2026, 4).ok, false);
        assert.equal(toggleBujoHabitDay(state, '2026-05', 'Inexistente', 0).ok, false);
        assert.equal(addBujoTransaction(state, 'invalido', 'Cafe', 10, 'expense').ok, false);
        assert.equal(deleteBujoTransaction(state, '2026-05', 0).ok, false);

        state = bujoReducer(undefined, { type: 'bujo/set', bujo: { user: { name: 'Ana' } } });
        assert.equal(state.user.name, 'Ana');

        state = bujoReducer(state, { type: 'bujo/setUserName', name: '  ' });
        assert.equal(state.user.name, 'Visitante Demo');
        assert.equal(updateBujoUserName(state, 'Lucas').state.user.name, 'Lucas');

        state = bujoReducer(state, {
            type: 'bujo/addLogEntry',
            dateKey: '2026-05-10',
            entryType: BUJO_ENTRY_TYPES[1],
            text: 'Reuniao demo'
        });
        state = bujoReducer(state, { type: 'bujo/toggleLogEntry', dateKey: '2026-05-10', index: 0 });
        assert.equal(state.monthlyLogs['2026-05-10'][0].completed, true);

        state = bujoReducer(state, { type: 'bujo/setFutureLog', monthKey: '2026-06', text: 'Estudar' });
        assert.equal(state.futureLog['2026-06'], 'Estudar');

        state = bujoReducer(state, { type: 'bujo/addCollection', name: 'Notas' });
        state = bujoReducer(state, { type: 'bujo/addCollection', name: 'Notas' }); // duplicada no-op
        assert.equal(addBujoCollectionItem(state, 'Notas', '   ').ok, false);
        state = bujoReducer(state, { type: 'bujo/addCollectionItem', collectionName: 'Notas', item: 'Item 1' });
        assert.deepEqual(state.collections.Notas, ['Item 1']);
        state = bujoReducer(state, { type: 'bujo/deleteCollectionItem', collectionName: 'Notas', index: 0 });
        assert.deepEqual(state.collections.Notas, []);
        state = bujoReducer(state, { type: 'bujo/deleteCollection', name: 'Notas' });
        assert.equal(Object.hasOwn(state.collections, 'Notas'), false);

        state = bujoReducer(state, {
            type: 'bujo/addHabit',
            monthKey: '2026-05',
            name: 'Hidratacao',
            year: 2026,
            monthIndex: 4
        });
        assert.equal(addBujoHabit(state, '2026-05', 'Hidratacao', 2026, 4).ok, false);
        assert.equal(toggleBujoHabitDay(state, '2026-05', 'Hidratacao', 99).ok, false);
        state = bujoReducer(state, {
            type: 'bujo/toggleHabitDay',
            monthKey: '2026-05',
            habitName: 'Hidratacao',
            dayIndex: 3
        });
        assert.equal(state.habits['2026-05'].Hidratacao[3], true);

        state = bujoReducer(state, {
            type: 'bujo/addTransaction',
            monthKey: '2026-05',
            description: 'Livro',
            amount: 55.5,
            transactionType: 'expense'
        });
        assert.equal(state.finances['2026-05'].length, 1);
        state = bujoReducer(state, { type: 'bujo/deleteTransaction', monthKey: '2026-05', index: 0 });
        assert.equal(state.finances['2026-05'].length, 0);

        const unchanged = bujoReducer(state, { type: 'bujo/desconhecido' });
        assert.equal(unchanged, state);
    });

    it('gerencia humor do mes e gratidao com validacao, resumo mensal e acoes no bujoReducer', () => {
        assert.equal(BUJO_MOOD_OPTIONS.length, 4);
        assert.equal(BUJO_GRATITUDE_LIMITS.maxItems, 3);
        assert.equal(BUJO_GRATITUDE_LIMITS.maxItemLength, 80);

        assert.equal(isValidDayKey('2024-02-29'), true);
        assert.equal(isValidDayKey('2026-02-29'), false);
        assert.equal(isValidDayKey('2026-13-01'), false);
        assert.equal(isValidDayKey('__proto__'), false);

        assert.equal(sanitizeGratitudeItemText(null), '');
        assert.equal(sanitizeGratitudeItemText(`  ${'a'.repeat(95)}  `).length, 80);
        assert.deepEqual(normalizeGratitudeItems(null), ['', '', '']);
        assert.deepEqual(normalizeGratitudeItems(['Um', 'Dois']), ['Um', 'Dois', '']);

        const initial = normalizeBujoState({});
        assert.equal(setBujoMood(initial, '2026-02-30', 4).ok, false);
        assert.equal(setBujoMood(initial, '2026-12-14', 5).ok, false);
        assert.equal(setBujoMood(initial, '2026-12-14', '4').ok, false);
        assert.equal(setBujoMood(initial, '2026-12-14', null).state, initial);
        assert.deepEqual(setBujoMood({}, '2026-12-14', null).state, initial);

        assert.equal(setBujoGratitude(initial, 'invalido', ['A']).ok, false);
        assert.equal(setBujoGratitude(initial, '2026-12-14', 'nao-array').ok, false);
        assert.equal(setBujoGratitude(initial, '2026-12-14', null).state, initial);
        assert.equal(setBujoGratitude(initial, '2026-12-14', ['', '', '']).state, initial);

        let state = bujoReducer(initial, { type: 'bujo/setMood', dateKey: '2026-12-14', mood: 4 });
        state = bujoReducer(state, { type: 'SET_MOOD', dateKey: '2026-12-13', mood: 2 });
        assert.equal(initial.moods['2026-12-14'], undefined);
        assert.equal(state.moods['2026-12-14'], 4);
        assert.equal(state.moods['2026-12-13'], 2);

        const summary = summarizeMonthlyMoods(state.moods, 2026, 11);
        assert.equal(summary.monthKey, '2026-12');
        assert.equal(summary.daysInMonth, 31);
        assert.equal(summary.recordedCount, 2);
        assert.deepEqual(summary.counts, { 1: 0, 2: 1, 3: 0, 4: 1 });
        assert.equal(summary.days[13].mood, 4);
        assert.equal(summary.days[0].mood, null);
        assert.equal(summarizeMonthlyMoods(null, 2026, 1).daysInMonth, 28);

        state = bujoReducer(state, { type: 'bujo/setMood', dateKey: '2026-12-13', mood: null });
        assert.equal(Object.hasOwn(state.moods, '2026-12-13'), false);

        state = bujoReducer(state, {
            type: 'bujo/setGratitude',
            dateKey: '2026-12-14',
            items: ['  Cafe calmo  ', 'Sol da manha', '']
        });
        assert.deepEqual(state.gratitude['2026-12-14'], ['Cafe calmo', 'Sol da manha', '']);

        state = bujoReducer(state, {
            type: 'SET_GRATITUDE',
            dateKey: '2026-12-14',
            items: ['  ', '', '']
        });
        assert.equal(Object.hasOwn(state.gratitude, '2026-12-14'), false);

        state = bujoReducer(state, {
            type: 'bujo/setGratitude',
            dateKey: '2026-12-14',
            items: ['Item A', 'Item B', 'Item C']
        });
        state = bujoReducer(state, { type: 'bujo/setGratitude', dateKey: '2026-12-14', items: null });
        assert.equal(Object.hasOwn(state.gratitude, '2026-12-14'), false);
    });
});
