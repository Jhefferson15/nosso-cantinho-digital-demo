import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    BUJO_ENTRY_TYPES,
    addBujoCollection,
    addBujoHabit,
    addBujoTransaction,
    addDailyLogEntry,
    calculateHabitCompletion,
    calculateMonthlyFinances,
    normalizeBujoState,
    normalizeGratitudeItems,
    setBujoGratitude,
    setBujoMood,
    setFutureLogEntry,
    summarizeMonthlyMoods,
    toggleHabitDay,
    validateTransaction
} from '../src/js/core/bujo-logic.js';
import {
    getNextFocusTrapIndex,
    getNextTabIndex
} from '../src/js/core/a11y-logic.js';
import { normalizeError } from '../src/js/core/errors.js';
import { measureJsonNestingDepth, parseJsonSafe } from '../src/js/core/json-security.js';
import {
    commentOnMomentInList,
    createMomentRecord,
    sanitizeMomentRecord,
    sanitizeMomentsList
} from '../src/js/core/moments-logic.js';
import {
    PLANS_IMPORT_LIMITS,
    calculatePlansProgress,
    isValidIsoDateString,
    reorderPlansByIds,
    togglePlanCompletion,
    validateImportedPlans
} from '../src/js/core/plans-logic.js';
import {
    escapeHtml,
    sanitizeHtml,
    sanitizeMediaUrl,
    sanitizeUrl
} from '../src/js/core/sanitize-logic.js';
import { deepClone } from '../src/js/core/store.js';
import { normalizeToastOptions } from '../src/js/core/ui-feedback-logic.js';
import { createMemoryStorageDriver } from '../src/js/repositories/storage-repository.js';
import { normalizeHashPath, resolveRoute } from '../src/js/router/route-utils.js';
import { createAppStateContainer } from '../src/js/services/app-store.js';
import { createPlansService } from '../src/js/services/plans-service.js';

function createSeededRng(seed = 0x5eed2026) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function randInt(rng, min, max) {
    return Math.floor(rng() * (max - min + 1)) + min;
}

function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
}

function shuffle(rng, arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

const FUZZ_TOKENS = [
    'abc', '   ', '', '123', 'true', 'false', 'null', '<script>alert(1)</script>',
    '<svg onload=alert(1)/>', '<img src=x onerror=alert(1)>', '<a href="https://example.com" target="_blank">x</a>',
    'javascript:alert(1)', '&#106;avascript:alert(1)', '//evil.example', '/\\evil',
    'data:image/svg+xml,<svg/>', 'data:image/png;base64,iVBORw0KGgo=',
    '__proto__', 'constructor', 'prototype', '{"a":[1,2]}', '[[[[[[[[[[1]]]]]]]]]]',
    '\u0000', '\u0085', '\u200B', '"\\"', '{', '}', '[', ']', '2026-02-29', '2024-02-29',
    './assets/img/momentos/momento-1.webp', '#/planos?x=1', 'https://user:pass@evil.example'
];

function buildFuzzString(rng, maxParts = 5) {
    const count = randInt(rng, 0, maxParts);
    let out = '';
    for (let i = 0; i < count; i += 1) {
        out += pick(rng, FUZZ_TOKENS);
    }
    return out;
}

function buildFuzzValue(rng, depth = 0) {
    const kind = randInt(rng, 0, depth >= 3 ? 5 : 7);
    switch (kind) {
        case 0: return null;
        case 1: return undefined;
        case 2: return rng() < 0.5;
        case 3: return (rng() - 0.5) * 1e6;
        case 4: return pick(rng, [Number.NaN, Number.POSITIVE_INFINITY, -1, 0, 1, 1.5]);
        case 5: return buildFuzzString(rng, 4);
        case 6: {
            const len = randInt(rng, 0, 5);
            return Array.from({ length: len }, () => buildFuzzValue(rng, depth + 1));
        }
        default: {
            const obj = {};
            const count = randInt(rng, 0, 5);
            for (let i = 0; i < count; i += 1) {
                const key = pick(rng, ['id', 'text', 'completed', 'targetDate', 'subtasks', 'extra', 'constructor', 'x']);
                obj[key] = buildFuzzValue(rng, depth + 1);
            }
            return obj;
        }
    }
}

describe('testes de propriedade e fuzzing deterministico', () => {
    it('propriedades matematicas e invariantes de bujo-logic e fuzzing defensivo', () => {
        const rng = createSeededRng(101);

        for (let trial = 0; trial < 120; trial += 1) {
            const txCount = randInt(rng, 0, 20);
            const txs = Array.from({ length: txCount }, () => ({
                type: pick(rng, ['income', 'expense', 'other', null]),
                amount: pick(rng, [0, -10, 0.1, 0.2, 15.75, Number.NaN, Number.POSITIVE_INFINITY, randInt(rng, 1, 10000) / 100])
            }));

            const sumA = calculateMonthlyFinances(txs);
            const sumB = calculateMonthlyFinances(shuffle(rng, txs));
            assert.deepEqual(sumA, sumB);
            assert.ok(sumA.totalIncome >= 0);
            assert.ok(sumA.totalExpenses >= 0);
            assert.equal(sumA.balance, Math.round((sumA.totalIncome - sumA.totalExpenses) * 100) / 100);

            const daysLen = randInt(rng, 1, 31);
            const days = Array.from({ length: daysLen }, () => rng() < 0.5);
            const idx = randInt(rng, 0, daysLen - 1);
            const once = toggleHabitDay(days, idx);
            const twice = toggleHabitDay(once, idx);
            assert.deepEqual(twice, days);

            const comp = calculateHabitCompletion(days);
            assert.equal(comp.total, daysLen);
            assert.ok(comp.completed >= 0 && comp.completed <= comp.total);
            assert.ok(comp.percentage >= 0 && comp.percentage <= 100);
        }

        for (let trial = 0; trial < 150; trial += 1) {
            const fuzzInput = buildFuzzValue(rng);
            const normalized = normalizeBujoState(fuzzInput);
            assert.equal(typeof normalized.user.name, 'string');
            assert.ok(normalized.user.name.length > 0);
            assert.equal(Object.hasOwn(normalized.collections, '__proto__'), false);
            assert.equal(Object.hasOwn(normalized.habits, '__proto__'), false);
            assert.equal(Object.hasOwn(normalized.moods, '__proto__'), false);
            assert.equal(Object.hasOwn(normalized.gratitude, '__proto__'), false);

            const fuzzKey = buildFuzzString(rng, 2);
            const fuzzVal = buildFuzzValue(rng);
            assert.doesNotThrow(() => validateTransaction(fuzzVal, fuzzVal, fuzzKey));
            assert.doesNotThrow(() => addBujoCollection(fuzzVal, fuzzKey));
            assert.doesNotThrow(() => addDailyLogEntry(normalized, fuzzKey, pick(rng, [...BUJO_ENTRY_TYPES, 'bad']), fuzzVal));
            assert.doesNotThrow(() => setFutureLogEntry(normalized, fuzzKey, fuzzVal));
            assert.doesNotThrow(() => addBujoHabit(normalized, fuzzKey, fuzzKey, 2026, 0));
            assert.doesNotThrow(() => addBujoTransaction(normalized, fuzzKey, fuzzVal, fuzzVal, fuzzKey));
            assert.doesNotThrow(() => setBujoMood(normalized, fuzzKey, fuzzVal));
            assert.doesNotThrow(() => setBujoGratitude(normalized, fuzzKey, fuzzVal));
            assert.equal(normalizeGratitudeItems(fuzzVal).length, 3);
            assert.equal(summarizeMonthlyMoods(fuzzVal, 2026, randInt(rng, 0, 11)).days.length >= 28, true);
        }

        assert.equal({}.polluted, undefined);
    });

    it('propriedades de plans-logic, roundtrip de importacao e fuzzing em parseJsonSafe/validateImportedPlans', () => {
        const rng = createSeededRng(202);
        const appState = createAppStateContainer({ storage: createMemoryStorageDriver() });
        const plansSvc = createPlansService(appState);

        // Propriedades em listas geradas validas + roundtrip de importacao
        for (let trial = 0; trial < 80; trial += 1) {
            const planCount = randInt(rng, 1, 15);
            const plans = Array.from({ length: planCount }, (_, i) => {
                const subCount = randInt(rng, 0, 6);
                const subtasks = Array.from({ length: subCount }, (__, j) => ({
                    id: (i + 1) * 100 + j,
                    text: `Etapa ${i}-${j}`,
                    completed: rng() < 0.5
                }));
                const useDate = rng() < 0.5;
                const targetDate = useDate ? `2026-0${randInt(rng, 1, 9)}-${String(randInt(rng, 10, 28))}` : null;
                return {
                    id: i + 1,
                    text: `Objetivo ${i + 1}`,
                    completed: subCount > 0 ? subtasks.every((s) => s.completed) : rng() < 0.5,
                    targetDate,
                    subtasks
                };
            });

            const prog = calculatePlansProgress(plans);
            assert.ok(prog.totalTasks >= plans.length);
            assert.ok(prog.completedTasks >= 0 && prog.completedTasks <= prog.totalTasks);
            assert.ok(prog.percentage >= 0 && prog.percentage <= 100);
            if (prog.completedTasks === 0) assert.equal(prog.percentage, 0);

            // Toggle propaga para todas as subtarefas
            const targetId = pick(rng, plans).id;
            const toggled = togglePlanCompletion(plans, targetId);
            assert.equal(toggled.length, plans.length);
            const toggledPlan = toggled.find((p) => p.id === targetId);
            assert.equal(toggledPlan.subtasks.every((s) => s.completed === toggledPlan.completed), true);

            // Reorder preserva o multiconjunto exato de IDs
            const randomOrder = shuffle(rng, plans.map((p) => p.id)).slice(0, randInt(rng, 0, plans.length));
            const reordered = reorderPlansByIds(plans, randomOrder);
            assert.deepEqual(
                reordered.map((p) => p.id).sort((a, b) => a - b),
                plans.map((p) => p.id).sort((a, b) => a - b)
            );

            // Roundtrip JSON -> parseAndValidateImport -> replacePlans
            const jsonText = JSON.stringify(plans);
            const imported = plansSvc.parseAndValidateImport(jsonText);
            assert.equal(imported.ok, true);
            assert.equal(imported.data.length, plans.length);
        }

        // Propriedade de validacao de datas ISO
        for (let trial = 0; trial < 150; trial += 1) {
            const year = randInt(rng, 1990, 2110);
            const month = randInt(rng, 0, 14);
            const day = randInt(rng, 0, 33);
            const str = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const valid = isValidIsoDateString(str);
            const probe = new Date(Date.UTC(year, month - 1, day));
            const expected =
                month >= 1 &&
                month <= 12 &&
                day >= 1 &&
                day <= 31 &&
                probe.getUTCFullYear() === year &&
                probe.getUTCMonth() === month - 1 &&
                probe.getUTCDate() === day;
            assert.equal(valid, expected, `Divergencia de data para ${str}`);
        }

        // Fuzzing pesado na importacao JSON e schema
        for (let trial = 0; trial < 250; trial += 1) {
            const fuzzedObj = buildFuzzValue(rng);
            const schemaRes = validateImportedPlans(fuzzedObj);
            assert.equal(typeof schemaRes.valid, 'boolean');
            assert.ok(Array.isArray(schemaRes.plans));

            const rawJson = rng() < 0.5
                ? buildFuzzString(rng, 6)
                : JSON.stringify(fuzzedObj);
            const safeRaw = typeof rawJson === 'string' ? rawJson : '';

            assert.doesNotThrow(() => measureJsonNestingDepth(safeRaw, PLANS_IMPORT_LIMITS.maxDepth));
            const parsed = parseJsonSafe(safeRaw, {
                maxBytes: PLANS_IMPORT_LIMITS.maxFileBytes,
                maxDepth: PLANS_IMPORT_LIMITS.maxDepth,
                maxNodes: PLANS_IMPORT_LIMITS.maxNodes
            });
            assert.equal(typeof parsed.ok, 'boolean');

            const svcRes = plansSvc.parseAndValidateImport(safeRaw);
            assert.equal(typeof svcRes.ok, 'boolean');
        }

        // Injecao explicita de chaves de prototipo em JSON cru
        const protoPayloads = [
            '[{"text":"Plano","__proto__":{"pollutedFuzz":1}}]',
            '[{"text":"Plano","subtasks":[{"text":"Sub","constructor":{"prototype":{"pollutedFuzz":1}}}]}]',
            '{"__proto__":{"pollutedFuzz":1}}'
        ];
        for (const payload of protoPayloads) {
            assert.equal(parseJsonSafe(payload).ok, false);
            assert.equal(plansSvc.parseAndValidateImport(payload).ok, false);
        }
        assert.equal({}.pollutedFuzz, undefined);
    });

    it('fuzzing de momentos, sanitizacao HTML/URL, roteador, acessibilidade, feedback e erros', () => {
        const rng = createSeededRng(303);
        const routesMap = {
            '#/': { title: 'Inicio' },
            '#/planos': { title: 'Planos' },
            '404': { title: '404' }
        };

        for (let trial = 0; trial < 250; trial += 1) {
            const s = buildFuzzString(rng, 5);

            // Sanitizacao nunca lanca e nunca deixa vetores executaveis passarem
            assert.doesNotThrow(() => escapeHtml(s));
            const cleanUrl = sanitizeUrl(s, { allowDataImage: true });
            assert.equal(/^(javascript|vbscript|file|blob|filesystem):/i.test(cleanUrl), false);
            assert.equal(sanitizeMediaUrl('data:image/svg+xml,<svg/>'), '');

            const cleanHtml = sanitizeHtml(s);
            const lowerHtml = cleanHtml.toLowerCase();
            assert.equal(lowerHtml.includes('<script'), false);
            assert.equal(lowerHtml.includes('<iframe'), false);
            assert.equal(lowerHtml.includes('<svg'), false);
            assert.equal(lowerHtml.includes('<style'), false);
            assert.equal(/\bon[a-z]+\s*=/.test(lowerHtml), false);
            assert.equal(/\bstyle\s*=/.test(lowerHtml), false);
            assert.equal(/\bname\s*=/.test(lowerHtml), false);

            // Roteador normaliza qualquer entrada para prefixo #/ seguro
            const normHash = normalizeHashPath(s);
            assert.ok(normHash.startsWith('#/'));
            assert.equal(normHash.includes('?'), false);
            if (normHash.length > 2) {
                assert.equal(normHash.endsWith('/'), false);
            }
            const resolved = resolveRoute(s, routesMap);
            assert.equal(typeof resolved.isNotFound, 'boolean');

            // Moments fuzzing
            const fuzzMoment = buildFuzzValue(rng);
            const sanitizedM = sanitizeMomentRecord(fuzzMoment);
            if (sanitizedM) {
                assert.ok(sanitizedM.likes >= 0);
                assert.ok(sanitizedM.comments.length <= 100);
            }
            assert.ok(Array.isArray(sanitizeMomentsList(fuzzMoment)));
            assert.doesNotThrow(() => createMomentRecord({ id: 1, imageUrl: s, caption: s }));
            assert.doesNotThrow(() => commentOnMomentInList([], 1, s));

            // Acessibilidade e feedback
            const total = randInt(rng, 1, 10);
            const curIdx = randInt(rng, -5, 15);
            const tabKey = pick(rng, ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter']);
            const nextTab = getNextTabIndex(curIdx, tabKey, total, {
                orientation: pick(rng, ['horizontal', 'vertical', 'both'])
            });
            if (nextTab !== null) {
                assert.ok(nextTab >= 0 && nextTab < total);
            }
            const nextTrap = getNextFocusTrapIndex(curIdx, rng() < 0.5, total);
            assert.ok(nextTrap >= 0 && nextTrap < total);

            const toast = normalizeToastOptions(s, {
                type: pick(rng, ['info', 'success', 'error', 'warning', 'unknown']),
                durationMs: randInt(rng, -5000, 50000)
            });
            if (toast.valid) {
                assert.ok(toast.config.durationMs >= 1500 && toast.config.durationMs <= 15000);
            }

            // Erros e clone
            const normalizedErr = normalizeError(buildFuzzValue(rng));
            assert.equal(normalizedErr.name, 'AppError');
            assert.doesNotThrow(() => deepClone(buildFuzzValue(rng)));
        }

        // Garantia especifica de noopener em tags <a> geradas com href externo aleatorio
        for (let trial = 0; trial < 50; trial += 1) {
            const pathPart = `doc-${randInt(rng, 1, 999)}`;
            const html = sanitizeHtml(`<a href="https://example.org/${pathPart}" target="_blank">Link</a>`);
            assert.equal(html.includes('rel="noopener noreferrer"'), true);
        }
    });
});
