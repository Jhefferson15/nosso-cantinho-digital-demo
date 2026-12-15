export const SYNC_QUEUE_STORAGE_KEY = 'nossoSyncQueue';

export const SYNC_STATUS = Object.freeze({
    PENDING: 'pending',
    SYNCING: 'syncing',
    SYNCED: 'synced',
    FAILED: 'failed'
});

export const SYNCABLE_ENTITIES = new Set(['bujo', 'plans', 'moments']);

export const SYNC_QUEUE_LIMITS = Object.freeze({
    maxItems: 200,
    maxPayloadBytes: 65536,
    maxActionLength: 80,
    maxSummaryLength: 140,
    maxErrorLength: 240,
    defaultMaxAttempts: 3,
    maxPayloadDepth: 6
});

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_STATUS_SET = new Set(Object.values(SYNC_STATUS));
const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F-\u009F]/g;

const ACTION_DESCRIPTIONS = Object.freeze({
    'bujo/setUserName': 'Perfil do Bullet Journal atualizado',
    'bujo/addLogEntry': 'Novo registro diário no Bullet Journal',
    'bujo/toggleLogEntry': 'Status de registro diário alterado',
    'bujo/setFutureLog': 'Registro futuro atualizado',
    'bujo/addCollection': 'Nova coleção criada',
    'bujo/deleteCollection': 'Coleção removida',
    'bujo/addCollectionItem': 'Item adicionado à coleção',
    'bujo/deleteCollectionItem': 'Item removido da coleção',
    'bujo/addHabit': 'Novo hábito adicionado',
    'bujo/toggleHabitDay': 'Marcação diária de hábito atualizada',
    'bujo/addTransaction': 'Lançamento financeiro registrado',
    'bujo/deleteTransaction': 'Lançamento financeiro removido',
    'bujo/setMood': 'Humor do dia atualizado',
    'bujo/setGratitude': 'Gratidão do dia atualizada',
    'plans/add': 'Novo plano criado',
    'plans/edit': 'Plano editado',
    'plans/delete': 'Plano removido',
    'plans/toggle': 'Conclusão de plano atualizada',
    'plans/addSubtask': 'Nova etapa adicionada ao plano',
    'plans/toggleSubtask': 'Etapa de plano atualizada',
    'plans/deleteSubtask': 'Etapa removida do plano',
    'plans/reorder': 'Ordem dos planos atualizada',
    'plans/set': 'Lista de planos atualizada',
    'moments/add': 'Novo momento adicionado',
    'moments/like': 'Curtida registrada em momento',
    'moments/comment': 'Comentário adicionado em momento'
});

function sanitizeText(raw, maxLen) {
    if (typeof raw !== 'string') return '';
    return raw.replace(CONTROL_CHARS_REGEX, ' ').trim().slice(0, maxLen);
}

function normalizeTimestamp(raw, fallbackIso = new Date().toISOString()) {
    if (typeof raw === 'string' && raw.trim()) {
        const parsed = Date.parse(raw);
        if (Number.isFinite(parsed)) {
            return new Date(parsed).toISOString();
        }
    }
    return fallbackIso;
}

/**
 * Sanitiza recursivamente o payload de operacao bloqueando chaves de prototipo e excessos.
 *
 * @param {unknown} value
 * @param {number} [depth]
 * @returns {unknown}
 */
export function sanitizeSyncPayload(value, depth = 0) {
    if (value === null || value === undefined) {
        return null;
    }
    if (typeof value === 'boolean') {
        return value;
    }
    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : null;
    }
    if (typeof value === 'string') {
        if (value.startsWith('data:image/') && value.length > 512) {
            return '[imagem-local]';
        }
        return value.replace(CONTROL_CHARS_REGEX, ' ').slice(0, 1000);
    }
    if (depth >= SYNC_QUEUE_LIMITS.maxPayloadDepth) {
        return null;
    }
    if (Array.isArray(value)) {
        return value.slice(0, 100).map((item) => sanitizeSyncPayload(item, depth + 1));
    }
    if (typeof value === 'object') {
        const clean = {};
        const entries = Object.entries(value).slice(0, 50);
        for (const [key, entryValue] of entries) {
            if (FORBIDDEN_KEYS.has(key) || Object.prototype.hasOwnProperty.call(Object.prototype, key)) {
                continue;
            }
            if (entryValue === undefined || typeof entryValue === 'function' || typeof entryValue === 'symbol') {
                continue;
            }
            clean[key] = sanitizeSyncPayload(entryValue, depth + 1);
        }
        return clean;
    }
    return null;
}

/**
 * Gera uma descricao amigavel em portugues para uma operacao enfileirada.
 *
 * @param {string} entity
 * @param {string} actionType
 * @returns {string}
 */
export function describeSyncAction(entity, actionType) {
    if (Object.hasOwn(ACTION_DESCRIPTIONS, actionType)) {
        return ACTION_DESCRIPTIONS[actionType];
    }
    const entityLabel = entity === 'bujo' ? 'Bullet Journal' : entity === 'plans' ? 'Planos' : 'Momentos';
    return `Alteração local em ${entityLabel}`;
}

/**
 * Sanitiza e valida um item individual da fila de sincronizacao.
 *
 * @param {unknown} rawItem
 * @returns {object|null}
 */
export function sanitizeSyncQueueItem(rawItem) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        return null;
    }

    const entity = typeof rawItem.entity === 'string' ? rawItem.entity.trim() : '';
    const actionType = sanitizeText(rawItem.actionType, SYNC_QUEUE_LIMITS.maxActionLength);
    if (!SYNCABLE_ENTITIES.has(entity) || !actionType) {
        return null;
    }

    const id = Number.isSafeInteger(rawItem.id) && rawItem.id > 0 ? rawItem.id : null;
    if (id === null) {
        return null;
    }

    const status = VALID_STATUS_SET.has(rawItem.status) ? rawItem.status : SYNC_STATUS.PENDING;
    const attempts = Number.isInteger(rawItem.attempts) && rawItem.attempts >= 0 ? rawItem.attempts : 0;
    const maxAttempts = Number.isInteger(rawItem.maxAttempts) && rawItem.maxAttempts >= 1 && rawItem.maxAttempts <= 10
        ? rawItem.maxAttempts
        : SYNC_QUEUE_LIMITS.defaultMaxAttempts;

    const payload = sanitizeSyncPayload(rawItem.payload ?? {});
    const serializedPayload = JSON.stringify(payload);
    if (serializedPayload.length > SYNC_QUEUE_LIMITS.maxPayloadBytes) {
        return null;
    }

    const summary = sanitizeText(rawItem.summary, SYNC_QUEUE_LIMITS.maxSummaryLength) || describeSyncAction(entity, actionType);
    const createdAt = normalizeTimestamp(rawItem.createdAt);
    const updatedAt = normalizeTimestamp(rawItem.updatedAt, createdAt);
    const lastError = rawItem.lastError
        ? sanitizeText(String(rawItem.lastError), SYNC_QUEUE_LIMITS.maxErrorLength)
        : null;

    return {
        id,
        entity,
        actionType,
        summary,
        payload,
        status,
        attempts,
        maxAttempts,
        createdAt,
        updatedAt,
        lastError
    };
}

/**
 * Valida se uma lista representa uma fila de sincronizacao integra.
 *
 * @param {unknown} list
 * @returns {boolean}
 */
export function isValidSyncQueueList(list) {
    if (!Array.isArray(list) || list.length > SYNC_QUEUE_LIMITS.maxItems) {
        return false;
    }
    return list.every((item) => sanitizeSyncQueueItem(item) !== null);
}

/**
 * Normaliza uma lista de operacoes da fila, descartando itens corrompidos ou excedentes.
 *
 * @param {unknown} list
 * @returns {Array<object>}
 */
export function sanitizeSyncQueueList(list) {
    if (!Array.isArray(list)) {
        return [];
    }
    const sanitized = [];
    const seenIds = new Set();
    for (const raw of list) {
        if (sanitized.length >= SYNC_QUEUE_LIMITS.maxItems) {
            break;
        }
        const clean = sanitizeSyncQueueItem(raw);
        if (clean && !seenIds.has(clean.id)) {
            seenIds.add(clean.id);
            sanitized.push(clean);
        }
    }
    return sanitized;
}

function allocateQueueId(queue, explicitId) {
    if (Number.isSafeInteger(explicitId) && explicitId > 0) {
        return explicitId;
    }
    const maxExisting = queue.reduce((max, item) => Math.max(max, item.id || 0), 0);
    return Math.max(Date.now(), maxExisting + 1);
}

/**
 * Enfileira uma operacao offline de forma imutavel respeitando limites e compactacao de sincronizados.
 *
 * @param {Array<object>} queue
 * @param {{ entity: string, actionType: string, payload?: unknown, summary?: string }} operation
 * @param {{ id?: number, now?: string, maxAttempts?: number }} [options]
 * @returns {{ ok: boolean, queue?: Array<object>, item?: object, error?: string }}
 */
export function enqueueSyncOperation(queue = [], operation = {}, options = {}) {
    const baseQueue = sanitizeSyncQueueList(queue);
    const entity = typeof operation?.entity === 'string' ? operation.entity.trim() : '';
    const actionType = sanitizeText(operation?.actionType, SYNC_QUEUE_LIMITS.maxActionLength);

    if (!SYNCABLE_ENTITIES.has(entity)) {
        return { ok: false, error: 'Entidade inválida para fila de sincronização.' };
    }
    if (!actionType) {
        return { ok: false, error: 'Tipo de ação inválido para fila de sincronização.' };
    }

    let workingQueue = baseQueue;
    if (workingQueue.length >= SYNC_QUEUE_LIMITS.maxItems) {
        workingQueue = pruneSyncedItems(workingQueue);
    }
    if (workingQueue.length >= SYNC_QUEUE_LIMITS.maxItems) {
        return { ok: false, error: 'Limite máximo da fila de sincronização atingido.' };
    }

    const nowIso = normalizeTimestamp(options.now);
    const id = allocateQueueId(workingQueue, options.id);
    const candidate = sanitizeSyncQueueItem({
        id,
        entity,
        actionType,
        summary: operation.summary || describeSyncAction(entity, actionType),
        payload: operation.payload ?? {},
        status: SYNC_STATUS.PENDING,
        attempts: 0,
        maxAttempts: options.maxAttempts ?? SYNC_QUEUE_LIMITS.defaultMaxAttempts,
        createdAt: nowIso,
        updatedAt: nowIso,
        lastError: null
    });

    if (!candidate) {
        return { ok: false, error: 'Payload excede o tamanho ou formato permitido na fila.' };
    }

    return {
        ok: true,
        item: candidate,
        queue: [...workingQueue, candidate]
    };
}

/**
 * Atualiza o status de um item para 'syncing' de forma imutavel.
 *
 * @param {Array<object>} queue
 * @param {number} itemId
 * @param {string} [now]
 */
export function markItemSyncing(queue = [], itemId, now) {
    const nowIso = normalizeTimestamp(now);
    return queue.map((item) =>
        item.id === itemId
            ? { ...item, status: SYNC_STATUS.SYNCING, updatedAt: nowIso, lastError: null }
            : item
    );
}

/**
 * Atualiza o status de um item para 'synced' de forma imutavel.
 *
 * @param {Array<object>} queue
 * @param {number} itemId
 * @param {string} [now]
 */
export function markItemSynced(queue = [], itemId, now) {
    const nowIso = normalizeTimestamp(now);
    return queue.map((item) =>
        item.id === itemId
            ? {
                ...item,
                status: SYNC_STATUS.SYNCED,
                attempts: (item.attempts || 0) + 1,
                updatedAt: nowIso,
                lastError: null
            }
            : item
    );
}

/**
 * Registra falha de sincronizacao de um item, incrementando tentativas.
 *
 * @param {Array<object>} queue
 * @param {number} itemId
 * @param {string} [errorMessage]
 * @param {string} [now]
 */
export function markItemFailed(queue = [], itemId, errorMessage = 'Falha ao sincronizar operação.', now) {
    const nowIso = normalizeTimestamp(now);
    const safeError = sanitizeText(String(errorMessage || 'Falha ao sincronizar operação.'), SYNC_QUEUE_LIMITS.maxErrorLength);
    return queue.map((item) => {
        if (item.id !== itemId) {
            return item;
        }
        return {
            ...item,
            status: SYNC_STATUS.FAILED,
            attempts: (item.attempts || 0) + 1,
            updatedAt: nowIso,
            lastError: safeError || 'Falha ao sincronizar operação.'
        };
    });
}

/**
 * Reabilita itens com falha para nova tentativa quando ainda houver margem ou por acao manual.
 *
 * @param {Array<object>} queue
 * @param {{ includeExhausted?: boolean, now?: string }} [options]
 */
export function resetFailedItemsForRetry(queue = [], options = {}) {
    const includeExhausted = Boolean(options.includeExhausted);
    const nowIso = normalizeTimestamp(options.now);

    return queue.map((item) => {
        if (item.status !== SYNC_STATUS.FAILED) {
            return item;
        }
        const canRetry = includeExhausted || item.attempts < item.maxAttempts;
        if (!canRetry) {
            return item;
        }
        return {
            ...item,
            status: SYNC_STATUS.PENDING,
            updatedAt: nowIso,
            lastError: null
        };
    });
}

/**
 * Remove itens ja sincronizados mantendo operacoes pendentes e com falha.
 *
 * @param {Array<object>} queue
 */
export function pruneSyncedItems(queue = []) {
    return queue.filter((item) => item.status !== SYNC_STATUS.SYNCED);
}

/**
 * Retorna resumo quantitativo da fila de sincronizacao para indicadores e badges.
 *
 * @param {Array<object>} queue
 */
export function summarizeSyncQueue(queue = []) {
    const list = Array.isArray(queue) ? queue : [];
    let pending = 0;
    let syncing = 0;
    let synced = 0;
    let failed = 0;

    for (const item of list) {
        if (item?.status === SYNC_STATUS.PENDING) pending += 1;
        else if (item?.status === SYNC_STATUS.SYNCING) syncing += 1;
        else if (item?.status === SYNC_STATUS.SYNCED) synced += 1;
        else if (item?.status === SYNC_STATUS.FAILED) failed += 1;
    }

    return {
        total: list.length,
        pending,
        syncing,
        synced,
        failed,
        actionable: pending + failed
    };
}
