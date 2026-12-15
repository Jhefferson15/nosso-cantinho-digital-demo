import { AppError, ERROR_CODES, failResult, okResult } from '../core/errors.js';
import { parseJsonSafe } from '../core/json-security.js';
import {
    PLANS_IMPORT_LIMITS,
    addPlanItem,
    addPlanSubtask,
    calculatePlansProgress,
    deletePlanItem,
    deletePlanSubtask,
    editPlanItem,
    reorderPlansByIds,
    togglePlanCompletion,
    toggleSubtaskCompletion,
    validateImportedPlans
} from '../core/plans-logic.js';
import { appState } from './app-store.js';

/**
 * Cria servico de aplicacao para planos e metas desacoplado de DOM e localStorage.
 *
 * @param {ReturnType<typeof import('./app-store.js').createAppStateContainer>} [stateContainer]
 */
export function createPlansService(stateContainer = appState) {
    let nextGeneratedId = 0;

    function allocateId() {
        nextGeneratedId = Math.max(nextGeneratedId + 1, Date.now());
        return nextGeneratedId;
    }

    function getPlans() {
        return stateContainer.getState().plans;
    }

    function getProgress() {
        return calculatePlansProgress(getPlans());
    }

    function applyValidated(checkFn, action) {
        const current = getPlans();
        const preview = checkFn(current);
        if (!preview.ok) {
            return failResult(
                new AppError(ERROR_CODES.VALIDATION_ERROR, preview.error)
            );
        }
        const persisted = stateContainer.dispatchSliceAction('plans', action);
        if (!persisted.ok) {
            return persisted;
        }
        return okResult(persisted.data.plans);
    }

    function addPlan(text, targetDate = null) {
        const id = allocateId();
        return applyValidated(
            (plans) => addPlanItem(plans, text, targetDate, id),
            { type: 'plans/add', text, targetDate, id }
        );
    }

    function editPlan(planId, text, targetDate) {
        return applyValidated(
            (plans) => editPlanItem(plans, planId, text, targetDate),
            { type: 'plans/edit', planId, text, targetDate }
        );
    }

    function deletePlan(planId) {
        return applyValidated(
            (plans) => deletePlanItem(plans, planId),
            { type: 'plans/delete', planId }
        );
    }

    function togglePlan(planId) {
        const current = getPlans();
        const exists = current.some((p) => p.id === planId);
        if (!exists) {
            return failResult(new AppError(ERROR_CODES.NOT_FOUND_ERROR, 'Plano não encontrado.'));
        }
        const persisted = stateContainer.dispatchSliceAction('plans', {
            type: 'plans/toggle',
            planId
        });
        if (!persisted.ok) return persisted;
        const updatedPlan = persisted.data.plans.find((p) => p.id === planId) || null;
        return okResult({ plans: persisted.data.plans, plan: updatedPlan });
    }

    function addSubtask(planId, text) {
        const subtaskId = allocateId();
        return applyValidated(
            (plans) => addPlanSubtask(plans, planId, text, subtaskId),
            { type: 'plans/addSubtask', planId, text, subtaskId }
        );
    }

    function toggleSubtask(planId, subtaskId) {
        const persisted = stateContainer.dispatchSliceAction('plans', {
            type: 'plans/toggleSubtask',
            planId,
            subtaskId
        });
        if (!persisted.ok) return persisted;
        return okResult(persisted.data.plans);
    }

    function deleteSubtask(planId, subtaskId) {
        return applyValidated(
            (plans) => deletePlanSubtask(plans, planId, subtaskId),
            { type: 'plans/deleteSubtask', planId, subtaskId }
        );
    }

    function reorderPlans(orderedIds) {
        const current = getPlans();
        if (!Array.isArray(orderedIds) || current.length === 0) {
            return okResult(current);
        }
        const preview = reorderPlansByIds(current, orderedIds);
        const persisted = stateContainer.dispatchSliceAction('plans', {
            type: 'plans/reorder',
            orderedIds: preview.map((p) => p.id)
        });
        if (!persisted.ok) return persisted;
        return okResult(persisted.data.plans);
    }

    function parseAndValidateImport(rawJsonText) {
        if (typeof rawJsonText !== 'string' || !rawJsonText.trim()) {
            return failResult(
                new AppError(ERROR_CODES.VALIDATION_ERROR, 'O arquivo selecionado está vazio.')
            );
        }

        const parsedResult = parseJsonSafe(rawJsonText, {
            maxBytes: PLANS_IMPORT_LIMITS.maxFileBytes,
            maxDepth: PLANS_IMPORT_LIMITS.maxDepth,
            maxNodes: PLANS_IMPORT_LIMITS.maxNodes
        });

        if (!parsedResult.ok) {
            return failResult(
                new AppError(ERROR_CODES.VALIDATION_ERROR, parsedResult.error, {
                    context: { reason: parsedResult.reason }
                })
            );
        }

        const validation = validateImportedPlans(parsedResult.data);
        if (!validation.valid) {
            return failResult(
                new AppError(ERROR_CODES.VALIDATION_ERROR, validation.error)
            );
        }
        return okResult(validation.plans);
    }

    function replacePlans(plansList) {
        const validation = validateImportedPlans(plansList);
        if (!validation.valid) {
            return failResult(
                new AppError(ERROR_CODES.VALIDATION_ERROR, validation.error)
            );
        }
        const persisted = stateContainer.dispatchSliceAction('plans', {
            type: 'plans/set',
            plans: validation.plans
        });
        if (!persisted.ok) return persisted;
        return okResult(persisted.data.plans);
    }

    function exportPlansPayload(referenceDate = new Date()) {
        const plans = getPlans();
        const dateTag = referenceDate.toISOString().split('T')[0];
        return {
            filename: `planos_demo_${dateTag}.json`,
            content: JSON.stringify(plans, null, 2),
            dataUrl: `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(plans, null, 2))}`
        };
    }

    function resetPlans() {
        return stateContainer.resetSlice('plans');
    }

    function subscribe(listener, options = {}) {
        return stateContainer.select((state) => state.plans, listener, options);
    }

    return {
        getPlans,
        getProgress,
        addPlan,
        editPlan,
        deletePlan,
        togglePlan,
        addSubtask,
        toggleSubtask,
        deleteSubtask,
        reorderPlans,
        parseAndValidateImport,
        replacePlans,
        exportPlansPayload,
        resetPlans,
        subscribe,
        togglePlanCompletion,
        toggleSubtaskCompletion
    };
}

export const plansService = createPlansService();
