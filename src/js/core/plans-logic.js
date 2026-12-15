import { FORBIDDEN_JSON_KEYS } from './json-security.js';

export const PLANS_IMPORT_LIMITS = Object.freeze({
    maxFileBytes: 256 * 1024,
    maxDepth: 8,
    maxNodes: 5000,
    maxPlans: 200,
    maxSubtasksPerPlan: 50,
    maxTextLength: 200
});

const ALLOWED_PLAN_KEYS = new Set(['id', 'text', 'completed', 'targetDate', 'subtasks']);
const ALLOWED_SUBTASK_KEYS = new Set(['id', 'text', 'completed']);
const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F-\u009F]/;
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function isPlainObject(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return false;
    }
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

function hasOnlyAllowedKeys(obj, allowedKeys) {
    for (const key of Object.getOwnPropertyNames(obj)) {
        if (FORBIDDEN_JSON_KEYS.has(key) || !allowedKeys.has(key)) {
            return { ok: false, key };
        }
    }
    return { ok: true };
}

function normalizePlanText(rawText) {
    if (typeof rawText !== 'string') return { ok: false, reason: 'type' };
    if (CONTROL_CHARS_REGEX.test(rawText)) return { ok: false, reason: 'control' };
    const trimmed = rawText.trim();
    if (!trimmed) return { ok: false, reason: 'empty' };
    if (trimmed.length > PLANS_IMPORT_LIMITS.maxTextLength) return { ok: false, reason: 'length' };
    return { ok: true, value: trimmed };
}

function isValidCompletionFlag(value) {
    return value === undefined || typeof value === 'boolean' || value === 0 || value === 1;
}

function parseOptionalSafeId(rawId) {
    if (rawId === undefined || rawId === null) {
        return { ok: true, provided: false, value: null };
    }
    if (typeof rawId !== 'number' || !Number.isSafeInteger(rawId) || rawId < 0) {
        return { ok: false };
    }
    return { ok: true, provided: true, value: rawId };
}

/**
 * Valida data no formato estrito YYYY-MM-DD verificando calendario real.
 *
 * @param {unknown} rawDate
 * @returns {boolean}
 */
export function isValidIsoDateString(rawDate) {
    if (typeof rawDate !== 'string') return false;
    const match = rawDate.match(ISO_DATE_REGEX);
    if (!match) return false;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return false;
    const probe = new Date(Date.UTC(year, month - 1, day));
    return (
        probe.getUTCFullYear() === year &&
        probe.getUTCMonth() === month - 1 &&
        probe.getUTCDate() === day
    );
}

/**
 * Calcula o progresso total dos planos considerando subtarefas quando presentes.
 *
 * @param {Array<{ completed?: boolean, subtasks?: Array<{ completed?: boolean }> }>} plans
 * @returns {{ totalTasks: number, completedTasks: number, percentage: number }}
 */
export function calculatePlansProgress(plans) {
    if (!Array.isArray(plans) || plans.length === 0) {
        return { totalTasks: 0, completedTasks: 0, percentage: 0 };
    }

    let totalTasks = 0;
    let completedTasks = 0;

    for (const plan of plans) {
        if (!plan || typeof plan !== 'object') continue;
        const subtasks = Array.isArray(plan.subtasks) ? plan.subtasks : [];
        if (subtasks.length > 0) {
            totalTasks += subtasks.length;
            completedTasks += subtasks.filter((st) => Boolean(st && st.completed)).length;
        } else {
            totalTasks += 1;
            if (plan.completed) {
                completedTasks += 1;
            }
        }
    }

    const percentage = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 1000) / 10 : 0;
    return { totalTasks, completedTasks, percentage };
}

/**
 * Alterna a conclusao de um plano e propaga para suas subtarefas.
 *
 * @param {Array<object>} plans
 * @param {number} planId
 * @returns {Array<object>}
 */
export function togglePlanCompletion(plans, planId) {
    if (!Array.isArray(plans)) return [];
    return plans.map((plan) => {
        if (!plan || plan.id !== planId) return plan;
        const nextCompleted = !plan.completed;
        const subtasks = Array.isArray(plan.subtasks)
            ? plan.subtasks.map((st) => ({ ...st, completed: nextCompleted }))
            : [];
        return { ...plan, completed: nextCompleted, subtasks };
    });
}

/**
 * Alterna a conclusao de uma subtarefa e sincroniza o status do plano pai.
 *
 * @param {Array<object>} plans
 * @param {number} planId
 * @param {number} subtaskId
 * @returns {Array<object>}
 */
export function toggleSubtaskCompletion(plans, planId, subtaskId) {
    if (!Array.isArray(plans)) return [];
    return plans.map((plan) => {
        if (!plan || plan.id !== planId) return plan;
        const subtasks = (Array.isArray(plan.subtasks) ? plan.subtasks : []).map((st) =>
            st && st.id === subtaskId ? { ...st, completed: !st.completed } : st
        );
        const allCompleted = subtasks.length > 0 && subtasks.every((st) => Boolean(st.completed));
        return {
            ...plan,
            completed: allCompleted,
            subtasks
        };
    });
}

/**
 * Reordena planos conforme lista de IDs recebida da interface.
 *
 * @param {Array<{ id: number }>} plans
 * @param {Array<number>} orderedIds
 * @returns {Array<{ id: number }>}
 */
export function reorderPlansByIds(plans, orderedIds) {
    if (!Array.isArray(plans)) return [];
    if (!Array.isArray(orderedIds)) return [...plans];
    const rank = new Map(orderedIds.map((id, index) => [id, index]));
    return [...plans].sort((a, b) => {
        const indexA = rank.has(a?.id) ? rank.get(a.id) : Number.MAX_SAFE_INTEGER;
        const indexB = rank.has(b?.id) ? rank.get(b.id) : Number.MAX_SAFE_INTEGER;
        return indexA - indexB;
    });
}

/**
 * Valida e normaliza dados de planos importados via JSON com verificacao estrita
 * de schema, tipos e limites quantitativos.
 *
 * @param {unknown} payload
 * @returns {{ valid: boolean, plans: Array<object>, error?: string }}
 */
export function validateImportedPlans(payload) {
    if (!Array.isArray(payload)) {
        return { valid: false, plans: [], error: 'O arquivo JSON precisa conter um array de planos.' };
    }
    if (payload.length === 0) {
        return { valid: false, plans: [], error: 'O arquivo JSON deve conter pelo menos um plano.' };
    }
    if (payload.length > PLANS_IMPORT_LIMITS.maxPlans) {
        return {
            valid: false,
            plans: [],
            error: `O arquivo excede o limite máximo de ${PLANS_IMPORT_LIMITS.maxPlans} planos por importação.`
        };
    }

    const baseId = Date.now();
    let fallbackSequence = 0;
    const seenPlanIds = new Set();
    const normalized = [];

    for (let i = 0; i < payload.length; i += 1) {
        const item = payload[i];
        if (!isPlainObject(item)) {
            return { valid: false, plans: [], error: `Item inválido na posição ${i}.` };
        }

        const keyCheck = hasOnlyAllowedKeys(item, ALLOWED_PLAN_KEYS);
        if (!keyCheck.ok) {
            return {
                valid: false,
                plans: [],
                error: `Propriedade não permitida ("${keyCheck.key}") no item ${i}.`
            };
        }

        const textCheck = normalizePlanText(item.text);
        if (!textCheck.ok) {
            return { valid: false, plans: [], error: `Texto inválido no plano da posição ${i}.` };
        }

        if (!isValidCompletionFlag(item.completed)) {
            return { valid: false, plans: [], error: `Campo "completed" inválido no plano da posição ${i}.` };
        }

        const idCheck = parseOptionalSafeId(item.id);
        if (!idCheck.ok) {
            return { valid: false, plans: [], error: `Identificador inválido no plano da posição ${i}.` };
        }
        let planId = idCheck.provided ? idCheck.value : baseId + (++fallbackSequence);
        while (!idCheck.provided && seenPlanIds.has(planId)) {
            planId = baseId + (++fallbackSequence);
        }
        if (seenPlanIds.has(planId)) {
            return { valid: false, plans: [], error: `Identificador duplicado (${planId}) no plano da posição ${i}.` };
        }
        seenPlanIds.add(planId);

        let targetDate = null;
        if (item.targetDate !== undefined && item.targetDate !== null && item.targetDate !== '') {
            if (!isValidIsoDateString(item.targetDate)) {
                return {
                    valid: false,
                    plans: [],
                    error: `Data meta inválida no plano da posição ${i}. Use o formato YYYY-MM-DD.`
                };
            }
            targetDate = item.targetDate;
        }

        if (item.subtasks !== undefined && !Array.isArray(item.subtasks)) {
            return {
                valid: false,
                plans: [],
                error: `Campo "subtasks" inválido no plano da posição ${i}. Esperado um array.`
            };
        }

        const rawSubtasks = Array.isArray(item.subtasks) ? item.subtasks : [];
        if (rawSubtasks.length > PLANS_IMPORT_LIMITS.maxSubtasksPerPlan) {
            return {
                valid: false,
                plans: [],
                error: `O plano na posição ${i} excede o limite de ${PLANS_IMPORT_LIMITS.maxSubtasksPerPlan} subtarefas.`
            };
        }

        const seenSubtaskIds = new Set();
        const subtasks = [];
        for (let idx = 0; idx < rawSubtasks.length; idx += 1) {
            const st = rawSubtasks[idx];
            if (!isPlainObject(st)) {
                return { valid: false, plans: [], error: `Subtarefa inválida no plano ${i}, posição ${idx}.` };
            }
            const subKeyCheck = hasOnlyAllowedKeys(st, ALLOWED_SUBTASK_KEYS);
            if (!subKeyCheck.ok) {
                return {
                    valid: false,
                    plans: [],
                    error: `Propriedade não permitida ("${subKeyCheck.key}") na subtarefa ${idx} do plano ${i}.`
                };
            }
            const subTextCheck = normalizePlanText(st.text);
            if (!subTextCheck.ok) {
                return { valid: false, plans: [], error: `Texto inválido na subtarefa ${idx} do plano ${i}.` };
            }
            if (!isValidCompletionFlag(st.completed)) {
                return { valid: false, plans: [], error: `Campo "completed" inválido na subtarefa ${idx} do plano ${i}.` };
            }
            const subIdCheck = parseOptionalSafeId(st.id);
            if (!subIdCheck.ok) {
                return { valid: false, plans: [], error: `Identificador inválido na subtarefa ${idx} do plano ${i}.` };
            }
            let subtaskId = subIdCheck.provided ? subIdCheck.value : baseId + (++fallbackSequence);
            while (!subIdCheck.provided && seenSubtaskIds.has(subtaskId)) {
                subtaskId = baseId + (++fallbackSequence);
            }
            if (seenSubtaskIds.has(subtaskId)) {
                return { valid: false, plans: [], error: `Identificador de subtarefa duplicado (${subtaskId}) no plano ${i}.` };
            }
            seenSubtaskIds.add(subtaskId);

            subtasks.push({
                id: subtaskId,
                text: subTextCheck.value,
                completed: Boolean(st.completed)
            });
        }

        normalized.push({
            id: planId,
            text: textCheck.value,
            completed: Boolean(item.completed),
            targetDate,
            subtasks
        });
    }

    return { valid: true, plans: normalized };
}

/**
 * Valida se o payload armazenado de planos e uma lista nao vazia valida.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidPlansList(value) {
    return Array.isArray(value) && value.length > 0;
}

/**
 * Valida se o payload persistido em repositorio e uma lista de planos valida (inclusive vazia).
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidStoredPlansList(value) {
    if (!Array.isArray(value)) return false;
    if (value.length === 0) return true;
    return validateImportedPlans(value).valid;
}

/**
 * Normaliza planos lidos ou salvos em repositorio descartando estruturas invalidas.
 *
 * @param {unknown} value
 * @returns {Array<object>}
 */
export function sanitizeStoredPlansList(value) {
    if (!Array.isArray(value) || value.length === 0) return [];
    const res = validateImportedPlans(value);
    return res.valid ? res.plans : [];
}

/**
 * Adiciona um novo plano no inicio da lista de forma imutavel.
 *
 * @param {Array<object>} plans
 * @param {unknown} rawText
 * @param {string|null} [targetDate]
 * @param {number} [id]
 * @returns {{ ok: boolean, error?: string, plans: Array<object>, plan?: object }}
 */
export function addPlanItem(plans = [], rawText = '', targetDate = null, id = Date.now()) {
    const safePlans = Array.isArray(plans) ? plans : [];
    const textCheck = normalizePlanText(rawText);
    if (!textCheck.ok) {
        return { ok: false, error: 'Informe um texto válido para o novo plano.', plans: safePlans };
    }

    const cleanTargetDate =
        typeof targetDate === 'string' && targetDate.trim() && isValidIsoDateString(targetDate.trim())
            ? targetDate.trim()
            : null;

    const plan = {
        id,
        text: textCheck.value,
        completed: false,
        targetDate: cleanTargetDate,
        subtasks: []
    };

    return {
        ok: true,
        plan,
        plans: [plan, ...safePlans]
    };
}

/**
 * Edita o titulo e opcionalmente a data meta de um plano existente de forma imutavel.
 *
 * @param {Array<object>} plans
 * @param {number} planId
 * @param {unknown} rawText
 * @param {string|null|undefined} [targetDate]
 * @returns {{ ok: boolean, error?: string, plans: Array<object> }}
 */
export function editPlanItem(plans = [], planId, rawText, targetDate) {
    const safePlans = Array.isArray(plans) ? plans : [];
    const textCheck = normalizePlanText(rawText);
    if (!textCheck.ok) {
        return { ok: false, error: 'O texto do plano não pode ficar vazio ou conter caracteres inválidos.', plans: safePlans };
    }

    const hasTargetDateUpdate = targetDate !== undefined;
    const cleanTargetDate =
        hasTargetDateUpdate && typeof targetDate === 'string' && targetDate.trim() && isValidIsoDateString(targetDate.trim())
            ? targetDate.trim()
            : null;

    let found = false;
    const nextPlans = safePlans.map((plan) => {
        if (!plan || plan.id !== planId) return plan;
        found = true;
        return {
            ...plan,
            text: textCheck.value,
            targetDate: hasTargetDateUpdate ? cleanTargetDate : (plan.targetDate ?? null)
        };
    });

    if (!found) {
        return { ok: false, error: 'Plano não encontrado.', plans: safePlans };
    }

    return { ok: true, plans: nextPlans };
}

/**
 * Remove um plano pelo ID de forma imutavel.
 *
 * @param {Array<object>} plans
 * @param {number} planId
 * @returns {{ ok: boolean, error?: string, plans: Array<object> }}
 */
export function deletePlanItem(plans = [], planId) {
    const safePlans = Array.isArray(plans) ? plans : [];
    const nextPlans = safePlans.filter((plan) => plan && plan.id !== planId);
    if (nextPlans.length === safePlans.length) {
        return { ok: false, error: 'Plano não encontrado.', plans: safePlans };
    }
    return { ok: true, plans: nextPlans };
}

/**
 * Adiciona uma nova subtarefa a um plano e reabre o plano pai de forma imutavel.
 *
 * @param {Array<object>} plans
 * @param {number} planId
 * @param {unknown} rawText
 * @param {number} [subtaskId]
 * @returns {{ ok: boolean, error?: string, plans: Array<object>, subtask?: object }}
 */
export function addPlanSubtask(plans = [], planId, rawText, subtaskId = Date.now()) {
    const safePlans = Array.isArray(plans) ? plans : [];
    const textCheck = normalizePlanText(rawText);
    if (!textCheck.ok) {
        return { ok: false, error: 'Informe um texto válido para a etapa.', plans: safePlans };
    }

    let createdSubtask = null;
    const nextPlans = safePlans.map((plan) => {
        if (!plan || plan.id !== planId) return plan;
        createdSubtask = { id: subtaskId, text: textCheck.value, completed: false };
        const subtasks = Array.isArray(plan.subtasks) ? [...plan.subtasks, createdSubtask] : [createdSubtask];
        return {
            ...plan,
            completed: false,
            subtasks
        };
    });

    if (!createdSubtask) {
        return { ok: false, error: 'Plano não encontrado.', plans: safePlans };
    }

    return { ok: true, subtask: createdSubtask, plans: nextPlans };
}

/**
 * Remove uma subtarefa de um plano de forma imutavel.
 *
 * @param {Array<object>} plans
 * @param {number} planId
 * @param {number} subtaskId
 * @returns {{ ok: boolean, error?: string, plans: Array<object> }}
 */
export function deletePlanSubtask(plans = [], planId, subtaskId) {
    const safePlans = Array.isArray(plans) ? plans : [];
    let removed = false;
    const nextPlans = safePlans.map((plan) => {
        if (!plan || plan.id !== planId) return plan;
        const currentSubtasks = Array.isArray(plan.subtasks) ? plan.subtasks : [];
        const filtered = currentSubtasks.filter((st) => st && st.id !== subtaskId);
        if (filtered.length !== currentSubtasks.length) {
            removed = true;
        }
        const allCompleted = filtered.length > 0 ? filtered.every((st) => Boolean(st.completed)) : Boolean(plan.completed);
        return {
            ...plan,
            completed: allCompleted,
            subtasks: filtered
        };
    });

    if (!removed) {
        return { ok: false, error: 'Etapa não encontrada.', plans: safePlans };
    }

    return { ok: true, plans: nextPlans };
}

/**
 * Reducer puro para a fatia de planos e metas.
 *
 * @param {Array<object>} state
 * @param {{ type: string, [key: string]: any }} action
 * @returns {Array<object>}
 */
export function plansReducer(state = [], action = {}) {
    switch (action.type) {
        case 'plans/set':
            return Array.isArray(action.plans) ? action.plans : state;
        case 'plans/add':
            return addPlanItem(state, action.text, action.targetDate, action.id).plans;
        case 'plans/edit':
            return editPlanItem(state, action.planId, action.text, action.targetDate).plans;
        case 'plans/delete':
            return deletePlanItem(state, action.planId).plans;
        case 'plans/toggle':
            return togglePlanCompletion(state, action.planId);
        case 'plans/addSubtask':
            return addPlanSubtask(state, action.planId, action.text, action.subtaskId).plans;
        case 'plans/toggleSubtask':
            return toggleSubtaskCompletion(state, action.planId, action.subtaskId);
        case 'plans/deleteSubtask':
            return deletePlanSubtask(state, action.planId, action.subtaskId).plans;
        case 'plans/reorder':
            return reorderPlansByIds(state, action.orderedIds || []);
        default:
            return state;
    }
}
