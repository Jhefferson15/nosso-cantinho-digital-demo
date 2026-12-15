import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    PLANS_IMPORT_LIMITS,
    addPlanItem,
    addPlanSubtask,
    calculatePlansProgress,
    deletePlanItem,
    deletePlanSubtask,
    editPlanItem,
    isValidIsoDateString,
    isValidPlansList,
    isValidStoredPlansList,
    plansReducer,
    reorderPlansByIds,
    sanitizeStoredPlansList,
    togglePlanCompletion,
    toggleSubtaskCompletion,
    validateImportedPlans
} from '../src/js/core/plans-logic.js';
import { parseJsonSafe } from '../src/js/core/json-security.js';

describe('plans-logic', () => {
    it('calcula progresso igual a zero para lista vazia', () => {
        assert.deepEqual(calculatePlansProgress([]), {
            totalTasks: 0,
            completedTasks: 0,
            percentage: 0
        });
    });

    it('calcula progresso somando subtarefas e planos simples', () => {
        const plans = [
            {
                id: 1,
                text: 'Viagem',
                completed: false,
                subtasks: [
                    { id: 11, text: 'Etapa 1', completed: true },
                    { id: 12, text: 'Etapa 2', completed: false }
                ]
            },
            {
                id: 2,
                text: 'Leitura',
                completed: true,
                subtasks: []
            }
        ];

        assert.deepEqual(calculatePlansProgress(plans), {
            totalTasks: 3,
            completedTasks: 2,
            percentage: 66.7
        });
    });

    it('alterna conclusao de um plano e propaga para suas subtarefas', () => {
        const plans = [
            {
                id: 10,
                text: 'Projeto',
                completed: false,
                subtasks: [
                    { id: 101, text: 'A', completed: true },
                    { id: 102, text: 'B', completed: false }
                ]
            },
            {
                id: 20,
                text: 'Outro',
                completed: false,
                subtasks: []
            }
        ];

        const afterComplete = togglePlanCompletion(plans, 10);
        assert.equal(afterComplete[0].completed, true);
        assert.deepEqual(
            afterComplete[0].subtasks.map((s) => s.completed),
            [true, true]
        );
        assert.equal(afterComplete[1].completed, false);

        const afterReopen = togglePlanCompletion(afterComplete, 10);
        assert.equal(afterReopen[0].completed, false);
        assert.deepEqual(
            afterReopen[0].subtasks.map((s) => s.completed),
            [false, false]
        );
    });

    it('sincroniza status do plano pai ao concluir todas as subtarefas', () => {
        const plans = [
            {
                id: 1,
                text: 'Estudos',
                completed: false,
                subtasks: [
                    { id: 101, text: 'Modulo 1', completed: true },
                    { id: 102, text: 'Modulo 2', completed: false }
                ]
            }
        ];

        const updated = toggleSubtaskCompletion(plans, 1, 102);
        assert.equal(updated[0].subtasks[1].completed, true);
        assert.equal(updated[0].completed, true);

        const reverted = toggleSubtaskCompletion(updated, 1, 101);
        assert.equal(reverted[0].subtasks[0].completed, false);
        assert.equal(reverted[0].completed, false);
    });

    it('reordena planos conforme lista de IDs', () => {
        const plans = [
            { id: 1, text: 'Primeiro' },
            { id: 2, text: 'Segundo' },
            { id: 3, text: 'Terceiro' }
        ];

        const reordered = reorderPlansByIds(plans, [3, 1, 2]);
        assert.deepEqual(
            reordered.map((p) => p.id),
            [3, 1, 2]
        );

        const partial = reorderPlansByIds(plans, [2]);
        assert.deepEqual(
            partial.map((p) => p.id),
            [2, 1, 3]
        );
    });

    it('valida importacao JSON de planos', () => {
        assert.equal(validateImportedPlans({ invalid: true }).valid, false);
        assert.equal(validateImportedPlans([{ text: '   ' }]).valid, false);

        const ok = validateImportedPlans([
            {
                id: 5,
                text: '  Novo objetivo  ',
                completed: 1,
                targetDate: '',
                subtasks: [{ text: '  Sub 1 ', completed: false }]
            }
        ]);

        assert.equal(ok.valid, true);
        assert.equal(ok.plans.length, 1);
        assert.equal(ok.plans[0].text, 'Novo objetivo');
        assert.equal(ok.plans[0].completed, true);
        assert.equal(ok.plans[0].targetDate, null);
        assert.equal(ok.plans[0].subtasks[0].text, 'Sub 1');
    });

    it('rejeita importacoes JSON maliciosas, tipos invalidos, datas invalidas e excessos de limite', () => {
        assert.equal(validateImportedPlans([]).valid, false);
        assert.equal(validateImportedPlans([null]).valid, false);
        assert.equal(validateImportedPlans([new Date()]).valid, false);
        assert.equal(validateImportedPlans([{ text: 'Ok', completed: 'false' }]).valid, false);
        assert.equal(validateImportedPlans([{ text: 'Ok', completed: {} }]).valid, false);
        assert.equal(validateImportedPlans([{ text: 'Ok', id: -5 }]).valid, false);
        assert.equal(validateImportedPlans([{ text: 'Ok', id: 1.5 }]).valid, false);
        assert.equal(
            validateImportedPlans([
                { id: 10, text: 'Plano 1' },
                { id: 10, text: 'Plano 2' }
            ]).valid,
            false
        );
        assert.equal(validateImportedPlans([{ text: 'Ok', targetDate: '2026-02-31' }]).valid, false);
        assert.equal(validateImportedPlans([{ text: 'Ok', targetDate: '<script>alert(1)</script>' }]).valid, false);
        assert.equal(isValidIsoDateString(20260228), false);
        assert.equal(isValidIsoDateString('2026-00-10'), false);
        assert.equal(isValidIsoDateString('2026-02-28'), true);
        assert.equal(isValidIsoDateString('2026-02-29'), false);
        assert.equal(isValidIsoDateString('2024-02-29'), true);
        assert.equal(isValidIsoDateString('2100-02-29'), false);

        assert.equal(validateImportedPlans([{ text: 'Ok', extraProp: 'nao-permitido' }]).valid, false);
        assert.equal(validateImportedPlans([{ text: 'Ok', subtasks: 'invalido' }]).valid, false);
        assert.equal(validateImportedPlans([{ text: 'Ok', subtasks: [null] }]).valid, false);
        assert.equal(validateImportedPlans([{ text: 'Ok', subtasks: [{ text: 123 }] }]).valid, false);
        assert.equal(validateImportedPlans([{ text: 'Ok', subtasks: [{ text: 'Sub', completed: 'sim' }] }]).valid, false);
        assert.equal(validateImportedPlans([{ text: 'Ok', subtasks: [{ text: 'Sub', id: -1 }] }]).valid, false);
        assert.equal(
            validateImportedPlans([{ text: 'Ok', subtasks: [{ id: 1, text: 'A' }, { id: 1, text: 'B' }] }]).valid,
            false
        );
        assert.equal(validateImportedPlans([{ text: 'Ok', subtasks: [{ text: 'Sub', extra: true }] }]).valid, false);
        assert.equal(validateImportedPlans([{ text: 'Linha\ncom\u0000controle' }]).valid, false);
        assert.equal(validateImportedPlans([{ text: 'A'.repeat(PLANS_IMPORT_LIMITS.maxTextLength + 1) }]).valid, false);

        const tooManyPlans = Array.from({ length: PLANS_IMPORT_LIMITS.maxPlans + 1 }, (_, idx) => ({
            id: idx + 1,
            text: `Plano ${idx + 1}`
        }));
        assert.equal(validateImportedPlans(tooManyPlans).valid, false);

        const tooManySubtasks = [
            {
                id: 1,
                text: 'Plano lotado',
                subtasks: Array.from({ length: PLANS_IMPORT_LIMITS.maxSubtasksPerPlan + 1 }, (_, idx) => ({
                    id: idx + 1,
                    text: `Etapa ${idx + 1}`
                }))
            }
        ];
        assert.equal(validateImportedPlans(tooManySubtasks).valid, false);

        const oversizedRaw = JSON.stringify([{ text: 'A'.repeat(PLANS_IMPORT_LIMITS.maxFileBytes) }]);
        const oversizedParsed = parseJsonSafe(oversizedRaw, {
            maxBytes: PLANS_IMPORT_LIMITS.maxFileBytes,
            maxDepth: PLANS_IMPORT_LIMITS.maxDepth,
            maxNodes: PLANS_IMPORT_LIMITS.maxNodes
        });
        assert.equal(oversizedParsed.ok, false);
        assert.equal(oversizedParsed.reason, 'size_exceeded');

        const deepNested = `${'['.repeat(25)}1${']'.repeat(25)}`;
        const deepParsed = parseJsonSafe(deepNested, { maxDepth: PLANS_IMPORT_LIMITS.maxDepth });
        assert.equal(deepParsed.ok, false);
        assert.equal(deepParsed.reason, 'depth_exceeded');

        const protoJson = '[{"__proto__":{"polluted":true},"text":"Plano"}]';
        const protoParsed = parseJsonSafe(protoJson);
        assert.equal(protoParsed.ok, false);
        assert.equal(protoParsed.reason, 'forbidden_key');
        assert.equal({}.polluted, undefined);
    });

    it('cobre CRUD imutavel, sanitizacao de armazenamento e todas as acoes de plansReducer', () => {
        assert.equal(isValidPlansList([]), false);
        assert.equal(isValidPlansList([{ id: 1 }]), true);
        assert.equal(isValidStoredPlansList([]), true);
        assert.equal(isValidStoredPlansList('nao-array'), false);
        assert.deepEqual(sanitizeStoredPlansList([{ text: 'ok' }]).length, 1);
        assert.deepEqual(sanitizeStoredPlansList([{ text: '' }]), []);
        assert.deepEqual(sanitizeStoredPlansList(null), []);

        assert.equal(addPlanItem([], '   ').ok, false);
        const added = addPlanItem([], 'Objetivo', '2026-02-31', 10);
        assert.equal(added.ok, true);
        assert.equal(added.plan.targetDate, null);

        assert.equal(editPlanItem(added.plans, 10, '').ok, false);
        assert.equal(editPlanItem(added.plans, 999, 'X').ok, false);
        assert.equal(deletePlanItem(added.plans, 999).ok, false);
        assert.equal(addPlanSubtask(added.plans, 10, '').ok, false);
        assert.equal(addPlanSubtask(added.plans, 999, 'Sub').ok, false);
        assert.equal(deletePlanSubtask(added.plans, 10, 999).ok, false);

        // Conclui plano e reabre ao adicionar subtarefa
        let state = plansReducer(undefined, { type: 'plans/set', plans: 'invalido' });
        assert.deepEqual(state, []);

        state = plansReducer(state, { type: 'plans/add', text: 'Meta A', targetDate: '2026-12-30', id: 1 });
        state = plansReducer(state, { type: 'plans/toggle', planId: 1 });
        assert.equal(state[0].completed, true);

        state = plansReducer(state, { type: 'plans/addSubtask', planId: 1, text: 'Etapa 1', subtaskId: 11 });
        assert.equal(state[0].completed, false);
        state = plansReducer(state, { type: 'plans/addSubtask', planId: 1, text: 'Etapa 2', subtaskId: 12 });
        state = plansReducer(state, { type: 'plans/toggleSubtask', planId: 1, subtaskId: 11 });
        assert.equal(state[0].completed, false);

        // Excluir a unica subtarefa pendente deve concluir o plano pai automaticamente
        state = plansReducer(state, { type: 'plans/deleteSubtask', planId: 1, subtaskId: 12 });
        assert.equal(state[0].completed, true);

        state = plansReducer(state, { type: 'plans/edit', planId: 1, text: 'Meta A Editada' });
        assert.equal(state[0].text, 'Meta A Editada');

        state = plansReducer(state, { type: 'plans/add', text: 'Meta B', targetDate: null, id: 2 });
        state = plansReducer(state, { type: 'plans/reorder', orderedIds: [1, 2] });
        assert.deepEqual(state.map((p) => p.id), [1, 2]);

        state = plansReducer(state, { type: 'plans/delete', planId: 2 });
        assert.equal(state.length, 1);

        assert.equal(plansReducer(state, { type: 'plans/unknown' }), state);
    });
});
