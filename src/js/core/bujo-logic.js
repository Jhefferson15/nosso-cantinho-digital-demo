/**
 * Gera chave mensal no formato YYYY-MM.
 *
 * @param {Date} date
 * @returns {string}
 */
export function getMonthKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Gera chave diaria no formato YYYY-MM-DD.
 *
 * @param {Date} date
 * @returns {string}
 */
export function getDayKey(date) {
    return `${getMonthKey(date)}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * Retorna os ultimos N meses terminando no mes da data de referencia.
 *
 * @param {Date} referenceDate
 * @param {number} count
 * @returns {Date[]}
 */
export function getLastNMonths(referenceDate, count = 6) {
    const months = [];
    for (let i = count - 1; i >= 0; i -= 1) {
        months.push(new Date(referenceDate.getFullYear(), referenceDate.getMonth() - i, 1));
    }
    return months;
}

/**
 * Formata valor numerico em moeda brasileira (BRL).
 *
 * @param {number} value
 * @returns {string}
 */
export function formatCurrencyBRL(value) {
    const safeValue = Number.isFinite(value) ? value : 0;
    return safeValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * Calcula totais de receitas, despesas e saldo para uma lista de transacoes.
 *
 * @param {Array<{ type: string, amount: number }>} transactions
 * @returns {{ totalIncome: number, totalExpenses: number, balance: number }}
 */
export function calculateMonthlyFinances(transactions = []) {
    let totalIncome = 0;
    let totalExpenses = 0;

    for (const trx of transactions) {
        const amount = Number(trx?.amount);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        if (trx.type === 'income') {
            totalIncome += amount;
        } else if (trx.type === 'expense') {
            totalExpenses += amount;
        }
    }

    const roundedIncome = Math.round(totalIncome * 100) / 100;
    const roundedExpenses = Math.round(totalExpenses * 100) / 100;
    const balance = Math.round((roundedIncome - roundedExpenses) * 100) / 100;

    return {
        totalIncome: roundedIncome,
        totalExpenses: roundedExpenses,
        balance
    };
}

/**
 * Valida e normaliza uma transacao financeira antes de persistir.
 *
 * @param {string} description
 * @param {number|string} rawAmount
 * @param {string} type
 * @returns {{ valid: boolean, error?: string, transaction?: { description: string, amount: number, type: 'income'|'expense' } }}
 */
export function validateTransaction(description, rawAmount, type) {
    const cleanDescription = typeof description === 'string' ? description.trim() : '';
    const amount = typeof rawAmount === 'number' ? rawAmount : Number.parseFloat(rawAmount);

    if (!cleanDescription) {
        return { valid: false, error: 'Informe uma descricao para a transacao.' };
    }
    if (!Number.isFinite(amount) || amount <= 0) {
        return { valid: false, error: 'Informe um valor numerico positivo.' };
    }
    if (type !== 'income' && type !== 'expense') {
        return { valid: false, error: 'Tipo de transacao invalido.' };
    }

    return {
        valid: true,
        transaction: {
            description: cleanDescription,
            amount: Math.round(amount * 100) / 100,
            type
        }
    };
}

/**
 * Monta serie historica dos ultimos N meses para o grafico financeiro.
 *
 * @param {Record<string, Array<{ type: string, amount: number }>>} financesMap
 * @param {Date} referenceDate
 * @param {number} monthsCount
 * @param {string} locale
 * @returns {{ keys: string[], labels: string[], balances: number[] }}
 */
export function buildFinanceSeries(financesMap = {}, referenceDate = new Date(), monthsCount = 6, locale = 'pt-BR') {
    const months = getLastNMonths(referenceDate, monthsCount);
    const keys = [];
    const labels = [];
    const balances = [];

    for (const monthDate of months) {
        const key = getMonthKey(monthDate);
        const transactions = financesMap && isSafeKey(key) ? financesMap[key] || [] : [];
        const { balance } = calculateMonthlyFinances(transactions);
        keys.push(key);
        labels.push(monthDate.toLocaleString(locale, { month: 'short' }));
        balances.push(balance);
    }

    return { keys, labels, balances };
}

/**
 * Monta serie historica de receitas, despesas e saldo dos ultimos N meses.
 *
 * @param {Record<string, Array<{ type: string, amount: number }>>} financesMap
 * @param {Date} referenceDate
 * @param {number} monthsCount
 * @param {string} locale
 * @returns {{ keys: string[], labels: string[], incomes: number[], expenses: number[], balances: number[] }}
 */
export function buildMonthlyIncomeExpenseSeries(financesMap = {}, referenceDate = new Date(), monthsCount = 6, locale = 'pt-BR') {
    const months = getLastNMonths(referenceDate, monthsCount);
    const keys = [];
    const labels = [];
    const incomes = [];
    const expenses = [];
    const balances = [];

    for (const monthDate of months) {
        const key = getMonthKey(monthDate);
        const transactions = financesMap && isSafeKey(key) ? financesMap[key] || [] : [];
        const { totalIncome, totalExpenses, balance } = calculateMonthlyFinances(transactions);
        keys.push(key);
        labels.push(monthDate.toLocaleString(locale, { month: 'short' }));
        incomes.push(totalIncome);
        expenses.push(totalExpenses);
        balances.push(balance);
    }

    return { keys, labels, incomes, expenses, balances };
}

/**
 * Cria vetor booleano com a quantidade exata de dias de um mes.
 *
 * @param {number} year
 * @param {number} monthIndex - 0 (janeiro) a 11 (dezembro)
 * @returns {boolean[]}
 */
export function createHabitTrackerArray(year, monthIndex) {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    return new Array(daysInMonth).fill(false);
}

/**
 * Alterna a marcacao de um dia especifico do habito de forma segura.
 *
 * @param {boolean[]} habitDays
 * @param {number} dayIndex
 * @returns {boolean[]}
 */
export function toggleHabitDay(habitDays, dayIndex) {
    if (!Array.isArray(habitDays) || dayIndex < 0 || dayIndex >= habitDays.length) {
        return Array.isArray(habitDays) ? [...habitDays] : [];
    }
    return habitDays.map((done, idx) => (idx === dayIndex ? !done : Boolean(done)));
}

/**
 * Calcula estatisticas de conclusao para um habito mensal.
 *
 * @param {boolean[]} habitDays
 * @returns {{ completed: number, total: number, percentage: number }}
 */
export function calculateHabitCompletion(habitDays = []) {
    if (!Array.isArray(habitDays) || habitDays.length === 0) {
        return { completed: 0, total: 0, percentage: 0 };
    }
    const completed = habitDays.filter(Boolean).length;
    const total = habitDays.length;
    const percentage = Math.round((completed / total) * 100);
    return { completed, total, percentage };
}

/**
 * Resume todos os habitos de um mes para dashboard e graficos.
 *
 * @param {Record<string, boolean[]>} habitsForMonth
 * @returns {Array<{ name: string, completed: number, total: number, percentage: number }>}
 */
export function summarizeMonthlyHabits(habitsForMonth = {}) {
    if (!isValidBujoState(habitsForMonth)) {
        return [];
    }
    return Object.entries(habitsForMonth).map(([name, days]) => ({
        name,
        ...calculateHabitCompletion(days)
    }));
}

/**
 * Tipos permitidos para registros diarios do Bullet Journal.
 */
export const BUJO_ENTRY_TYPES = Object.freeze(['• Tarefa', 'o Evento', '– Nota']);
const BUJO_ENTRY_TYPE_SET = new Set(BUJO_ENTRY_TYPES);

/**
 * Niveis permitidos para o rastreador de humor (forma + cor + rotulo pt-BR).
 */
export const BUJO_MOOD_OPTIONS = Object.freeze([
    Object.freeze({ level: 4, label: 'Ótimo', icon: 'mood-4' }),
    Object.freeze({ level: 3, label: 'Bom', icon: 'mood-3' }),
    Object.freeze({ level: 2, label: 'Mais ou menos', icon: 'mood-2' }),
    Object.freeze({ level: 1, label: 'Difícil', icon: 'mood-1' })
]);
const BUJO_MOOD_LEVEL_SET = new Set(BUJO_MOOD_OPTIONS.map((opt) => opt.level));

/**
 * Limites estruturais para o registro diario de gratidao ("tres coisas boas").
 */
export const BUJO_GRATITUDE_LIMITS = Object.freeze({
    maxItems: 3,
    maxItemLength: 80
});

const GRATITUDE_CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g;
const DAY_KEY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

const FORBIDDEN_OBJECT_KEYS = new Set([
    '__proto__',
    'constructor',
    'prototype',
    'toString',
    'valueOf',
    'hasOwnProperty',
    'isPrototypeOf',
    'propertyIsEnumerable',
    'toLocaleString'
]);

function isSafeKey(key) {
    return typeof key === 'string' && key.length > 0 && !FORBIDDEN_OBJECT_KEYS.has(key);
}

/**
 * Valida chave diaria no formato YYYY-MM-DD verificando calendario real.
 *
 * @param {unknown} dateKey
 * @returns {boolean}
 */
export function isValidDayKey(dateKey) {
    if (!isSafeKey(dateKey)) return false;
    const match = dateKey.match(DAY_KEY_REGEX);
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
 * Sanitiza uma linha de gratidao removendo controles invisiveis e limitando a 80 caracteres.
 *
 * @param {unknown} rawText
 * @returns {string}
 */
export function sanitizeGratitudeItemText(rawText) {
    if (typeof rawText !== 'string') return '';
    return rawText
        .replace(GRATITUDE_CONTROL_CHARS_REGEX, ' ')
        .trim()
        .slice(0, BUJO_GRATITUDE_LIMITS.maxItemLength);
}

/**
 * Normaliza entrada diaria de gratidao em tupla fixa de 3 strings.
 *
 * @param {unknown} rawItems
 * @returns {[string, string, string]}
 */
export function normalizeGratitudeItems(rawItems) {
    if (!Array.isArray(rawItems)) {
        return ['', '', ''];
    }
    return [
        sanitizeGratitudeItemText(rawItems[0]),
        sanitizeGratitudeItemText(rawItems[1]),
        sanitizeGratitudeItemText(rawItems[2])
    ];
}

/**
 * Valida se o objeto representa um estado valido do Bullet Journal.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidBujoState(value) {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function sanitizeCollectionsMap(rawCollections) {
    if (!isValidBujoState(rawCollections)) return {};
    const clean = {};
    for (const [name, items] of Object.entries(rawCollections)) {
        if (!isSafeKey(name) || !name.trim() || !Array.isArray(items)) continue;
        clean[name] = items
            .filter((item) => typeof item === 'string' && item.trim())
            .map((item) => item.trim().slice(0, 300));
    }
    return clean;
}

function sanitizeMonthlyLogsMap(rawLogs) {
    if (!isValidBujoState(rawLogs)) return {};
    const clean = {};
    for (const [dateKey, entries] of Object.entries(rawLogs)) {
        if (!isSafeKey(dateKey) || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Array.isArray(entries)) continue;
        clean[dateKey] = entries
            .filter((entry) => entry && typeof entry === 'object' && typeof entry.text === 'string' && entry.text.trim())
            .map((entry) => ({
                type: BUJO_ENTRY_TYPE_SET.has(entry.type) ? entry.type : BUJO_ENTRY_TYPES[0],
                text: entry.text.trim().slice(0, 300),
                completed: Boolean(entry.completed)
            }));
    }
    return clean;
}

function sanitizeHabitsMap(rawHabits) {
    if (!isValidBujoState(rawHabits)) return {};
    const clean = {};
    for (const [monthKey, monthHabits] of Object.entries(rawHabits)) {
        if (!isSafeKey(monthKey) || !/^\d{4}-\d{2}$/.test(monthKey) || !isValidBujoState(monthHabits)) continue;
        const cleanMonth = {};
        for (const [habitName, days] of Object.entries(monthHabits)) {
            if (!isSafeKey(habitName) || !habitName.trim() || !Array.isArray(days)) continue;
            cleanMonth[habitName] = days.slice(0, 31).map((done) => Boolean(done));
        }
        clean[monthKey] = cleanMonth;
    }
    return clean;
}

function sanitizeFinancesMap(rawFinances) {
    if (!isValidBujoState(rawFinances)) return {};
    const clean = {};
    for (const [monthKey, transactions] of Object.entries(rawFinances)) {
        if (!isSafeKey(monthKey) || !/^\d{4}-\d{2}$/.test(monthKey) || !Array.isArray(transactions)) continue;
        clean[monthKey] = transactions
            .filter((trx) => {
                if (!trx || typeof trx !== 'object') return false;
                const amount = Number(trx.amount);
                return (
                    typeof trx.description === 'string' &&
                    trx.description.trim() &&
                    Number.isFinite(amount) &&
                    amount > 0 &&
                    (trx.type === 'income' || trx.type === 'expense')
                );
            })
            .map((trx) => ({
                description: trx.description.trim().slice(0, 200),
                amount: Math.round(Number(trx.amount) * 100) / 100,
                type: trx.type
            }));
    }
    return clean;
}

function sanitizeFutureLogMap(rawFutureLog) {
    if (!isValidBujoState(rawFutureLog)) return {};
    const clean = {};
    for (const [monthKey, text] of Object.entries(rawFutureLog)) {
        if (!isSafeKey(monthKey) || !/^\d{4}-\d{2}$/.test(monthKey) || typeof text !== 'string') continue;
        clean[monthKey] = text.slice(0, 2000);
    }
    return clean;
}

function sanitizeMoodsMap(rawMoods) {
    if (!isValidBujoState(rawMoods)) return {};
    const clean = {};
    for (const [dateKey, level] of Object.entries(rawMoods)) {
        if (!isValidDayKey(dateKey)) continue;
        if (typeof level !== 'number' || !Number.isInteger(level) || !BUJO_MOOD_LEVEL_SET.has(level)) continue;
        clean[dateKey] = level;
    }
    return clean;
}

function sanitizeGratitudeMap(rawGratitude) {
    if (!isValidBujoState(rawGratitude)) return {};
    const clean = {};
    for (const [dateKey, rawItems] of Object.entries(rawGratitude)) {
        if (!isValidDayKey(dateKey) || !Array.isArray(rawItems)) continue;
        const tuple = normalizeGratitudeItems(rawItems);
        if (tuple.some(Boolean)) {
            clean[dateKey] = tuple;
        }
    }
    return clean;
}

/**
 * Garante estrutura minima normalizada do estado do Bullet Journal.
 * Preserva compatibilidade com backups antigos sem os campos moods e gratitude.
 *
 * @param {unknown} rawState
 * @returns {object}
 */
export function normalizeBujoState(rawState) {
    const base = isValidBujoState(rawState) ? rawState : {};
    const rawUserName = isValidBujoState(base.user) && typeof base.user.name === 'string'
        ? base.user.name.trim().slice(0, 80)
        : '';
    return {
        user: { name: rawUserName || 'Visitante Demo' },
        collections: sanitizeCollectionsMap(base.collections),
        monthlyLogs: sanitizeMonthlyLogsMap(base.monthlyLogs),
        habits: sanitizeHabitsMap(base.habits),
        finances: sanitizeFinancesMap(base.finances),
        futureLog: sanitizeFutureLogMap(base.futureLog),
        moods: sanitizeMoodsMap(base.moods),
        gratitude: sanitizeGratitudeMap(base.gratitude)
    };
}

/**
 * Adiciona uma nova colecao ao Bujo validando duplicatas e nome vazio.
 *
 * @param {Record<string, string[]>} collections
 * @param {string} rawName
 * @returns {{ ok: boolean, error?: string, collections: Record<string, string[]> }}
 */
export function addBujoCollection(collections = {}, rawName = '') {
    const safeCollections = isValidBujoState(collections) ? collections : {};
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    if (!name || !isSafeKey(name)) {
        return { ok: false, error: 'Informe um nome valido para a colecao.', collections: safeCollections };
    }
    if (Object.prototype.hasOwnProperty.call(safeCollections, name)) {
        return { ok: false, error: 'Uma colecao com este nome ja existe.', collections: safeCollections };
    }
    return {
        ok: true,
        collections: {
            ...safeCollections,
            [name]: []
        }
    };
}

/**
 * Valida e normaliza um registro diario (tarefa, evento ou nota).
 *
 * @param {string} rawType
 * @param {unknown} rawText
 * @returns {{ ok: boolean, error?: string, entry?: { type: string, text: string, completed: boolean } }}
 */
export function validateDailyLogEntry(rawType, rawText) {
    const text = typeof rawText === 'string' ? rawText.trim() : '';
    if (!text) {
        return { ok: false, error: 'Escreva uma anotação antes de adicionar.' };
    }
    const type = BUJO_ENTRY_TYPE_SET.has(rawType) ? rawType : BUJO_ENTRY_TYPES[0];
    return {
        ok: true,
        entry: {
            type,
            text,
            completed: false
        }
    };
}

/**
 * Adiciona um registro diario em uma data especifica de forma imutavel.
 *
 * @param {object} bujoState
 * @param {string} dateKey
 * @param {string} rawType
 * @param {unknown} rawText
 * @returns {{ ok: boolean, error?: string, state: object }}
 */
export function addDailyLogEntry(bujoState, dateKey, rawType, rawText) {
    if (!isSafeKey(dateKey) || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        return { ok: false, error: 'Data inválida para o registro diário.', state: bujoState };
    }
    const validated = validateDailyLogEntry(rawType, rawText);
    if (!validated.ok) {
        return { ok: false, error: validated.error, state: bujoState };
    }

    const state = normalizeBujoState(bujoState);
    const currentEntries = Array.isArray(state.monthlyLogs[dateKey]) ? state.monthlyLogs[dateKey] : [];
    return {
        ok: true,
        state: {
            ...state,
            monthlyLogs: {
                ...state.monthlyLogs,
                [dateKey]: [...currentEntries, validated.entry]
            }
        }
    };
}

/**
 * Alterna o estado de conclusao de um registro diario pelo indice.
 *
 * @param {object} bujoState
 * @param {string} dateKey
 * @param {number} index
 * @returns {{ ok: boolean, error?: string, state: object }}
 */
export function toggleDailyLogEntry(bujoState, dateKey, index) {
    const state = normalizeBujoState(bujoState);
    const currentEntries = state.monthlyLogs[dateKey];
    if (!Array.isArray(currentEntries) || !Number.isInteger(index) || index < 0 || index >= currentEntries.length) {
        return { ok: false, error: 'Registro diário não encontrado.', state: bujoState };
    }

    const updatedEntries = currentEntries.map((entry, idx) =>
        idx === index ? { ...entry, completed: !entry.completed } : entry
    );

    return {
        ok: true,
        state: {
            ...state,
            monthlyLogs: {
                ...state.monthlyLogs,
                [dateKey]: updatedEntries
            }
        }
    };
}

/**
 * Atualiza o texto de planejamento de um mes no Registro Futuro.
 *
 * @param {object} bujoState
 * @param {string} monthKey
 * @param {unknown} rawText
 * @returns {{ ok: boolean, state: object }}
 */
export function setFutureLogEntry(bujoState, monthKey, rawText) {
    if (!isSafeKey(monthKey) || !/^\d{4}-\d{2}$/.test(monthKey)) {
        return { ok: false, error: 'Mês inválido para o registro futuro.', state: bujoState };
    }
    const state = normalizeBujoState(bujoState);
    const text = typeof rawText === 'string' ? rawText : '';
    return {
        ok: true,
        state: {
            ...state,
            futureLog: {
                ...state.futureLog,
                [monthKey]: text
            }
        }
    };
}

/**
 * Remove uma colecao pelo nome.
 *
 * @param {object} bujoState
 * @param {string} collectionName
 * @returns {{ ok: boolean, error?: string, state: object }}
 */
export function deleteBujoCollection(bujoState, collectionName) {
    const state = normalizeBujoState(bujoState);
    if (!Object.prototype.hasOwnProperty.call(state.collections, collectionName)) {
        return { ok: false, error: 'Coleção não encontrada.', state: bujoState };
    }
    const nextCollections = { ...state.collections };
    delete nextCollections[collectionName];
    return {
        ok: true,
        state: {
            ...state,
            collections: nextCollections
        }
    };
}

/**
 * Adiciona um item em uma colecao existente.
 *
 * @param {object} bujoState
 * @param {string} collectionName
 * @param {unknown} rawItem
 * @returns {{ ok: boolean, error?: string, state: object }}
 */
export function addBujoCollectionItem(bujoState, collectionName, rawItem) {
    const state = normalizeBujoState(bujoState);
    if (!collectionName || !Object.prototype.hasOwnProperty.call(state.collections, collectionName)) {
        return { ok: false, error: 'Selecione uma coleção válida primeiro.', state: bujoState };
    }
    const cleanItem = typeof rawItem === 'string' ? rawItem.trim() : '';
    if (!cleanItem) {
        return { ok: false, error: 'Informe um item para adicionar.', state: bujoState };
    }
    const currentItems = Array.isArray(state.collections[collectionName]) ? state.collections[collectionName] : [];
    return {
        ok: true,
        state: {
            ...state,
            collections: {
                ...state.collections,
                [collectionName]: [...currentItems, cleanItem]
            }
        }
    };
}

/**
 * Remove um item de uma colecao pelo indice.
 *
 * @param {object} bujoState
 * @param {string} collectionName
 * @param {number} index
 * @returns {{ ok: boolean, error?: string, state: object }}
 */
export function deleteBujoCollectionItem(bujoState, collectionName, index) {
    const state = normalizeBujoState(bujoState);
    const items = state.collections[collectionName];
    if (!Array.isArray(items) || !Number.isInteger(index) || index < 0 || index >= items.length) {
        return { ok: false, error: 'Item da coleção não encontrado.', state: bujoState };
    }
    return {
        ok: true,
        state: {
            ...state,
            collections: {
                ...state.collections,
                [collectionName]: items.filter((_, idx) => idx !== index)
            }
        }
    };
}

/**
 * Adiciona um novo habito para o mes informado.
 *
 * @param {object} bujoState
 * @param {string} monthKey
 * @param {unknown} rawName
 * @param {number} year
 * @param {number} monthIndex
 * @returns {{ ok: boolean, error?: string, state: object }}
 */
export function addBujoHabit(bujoState, monthKey, rawName, year, monthIndex) {
    if (!isSafeKey(monthKey) || !/^\d{4}-\d{2}$/.test(monthKey)) {
        return { ok: false, error: 'Mês inválido para o hábito.', state: bujoState };
    }
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    if (!name || !isSafeKey(name)) {
        return { ok: false, error: 'Informe um nome valido para o hábito.', state: bujoState };
    }

    const state = normalizeBujoState(bujoState);
    const monthHabits = isValidBujoState(state.habits[monthKey]) ? state.habits[monthKey] : {};
    if (Object.prototype.hasOwnProperty.call(monthHabits, name)) {
        return { ok: false, error: 'Este hábito já existe para este mês.', state: bujoState };
    }

    return {
        ok: true,
        state: {
            ...state,
            habits: {
                ...state.habits,
                [monthKey]: {
                    ...monthHabits,
                    [name]: createHabitTrackerArray(year, monthIndex)
                }
            }
        }
    };
}

/**
 * Alterna um dia em um habito mensal no estado do Bullet Journal.
 *
 * @param {object} bujoState
 * @param {string} monthKey
 * @param {string} habitName
 * @param {number} dayIndex
 * @returns {{ ok: boolean, error?: string, state: object }}
 */
export function toggleBujoHabitDay(bujoState, monthKey, habitName, dayIndex) {
    const state = normalizeBujoState(bujoState);
    const monthHabits = isSafeKey(monthKey) ? state.habits[monthKey] : null;
    const habitDays = monthHabits && isSafeKey(habitName) && Object.prototype.hasOwnProperty.call(monthHabits, habitName)
        ? monthHabits[habitName]
        : null;
    if (!Array.isArray(habitDays) || !Number.isInteger(dayIndex) || dayIndex < 0 || dayIndex >= habitDays.length) {
        return { ok: false, error: 'Dia do hábito não encontrado.', state: bujoState };
    }

    return {
        ok: true,
        state: {
            ...state,
            habits: {
                ...state.habits,
                [monthKey]: {
                    ...monthHabits,
                    [habitName]: toggleHabitDay(habitDays, dayIndex)
                }
            }
        }
    };
}

/**
 * Adiciona uma transacao financeira validada ao mes informado.
 *
 * @param {object} bujoState
 * @param {string} monthKey
 * @param {unknown} description
 * @param {number|string} rawAmount
 * @param {string} type
 * @returns {{ ok: boolean, error?: string, state: object }}
 */
export function addBujoTransaction(bujoState, monthKey, description, rawAmount, type) {
    if (!isSafeKey(monthKey) || !/^\d{4}-\d{2}$/.test(monthKey)) {
        return { ok: false, error: 'Mês inválido para a transação.', state: bujoState };
    }
    const validated = validateTransaction(description, rawAmount, type);
    if (!validated.valid) {
        return { ok: false, error: validated.error, state: bujoState };
    }

    const state = normalizeBujoState(bujoState);
    const currentTransactions = Array.isArray(state.finances[monthKey]) ? state.finances[monthKey] : [];
    return {
        ok: true,
        state: {
            ...state,
            finances: {
                ...state.finances,
                [monthKey]: [...currentTransactions, validated.transaction]
            }
        }
    };
}

/**
 * Remove uma transacao financeira pelo indice no mes informado.
 *
 * @param {object} bujoState
 * @param {string} monthKey
 * @param {number} index
 * @returns {{ ok: boolean, error?: string, state: object }}
 */
export function deleteBujoTransaction(bujoState, monthKey, index) {
    const state = normalizeBujoState(bujoState);
    const transactions = state.finances[monthKey];
    if (!Array.isArray(transactions) || !Number.isInteger(index) || index < 0 || index >= transactions.length) {
        return { ok: false, error: 'Transação não encontrada.', state: bujoState };
    }

    return {
        ok: true,
        state: {
            ...state,
            finances: {
                ...state.finances,
                [monthKey]: transactions.filter((_, idx) => idx !== index)
            }
        }
    };
}

/**
 * Resume os registros de humor de um mes especifico (dias 1..N e contagem por nivel).
 *
 * @param {Record<string, number>} moodsMap
 * @param {number} year
 * @param {number} monthIndex - 0 (janeiro) a 11 (dezembro)
 * @returns {{
 *   monthKey: string,
 *   daysInMonth: number,
 *   recordedCount: number,
 *   counts: { 1: number, 2: number, 3: number, 4: number },
 *   days: Array<{ day: number, dateKey: string, mood: number|null }>
 * }}
 */
export function summarizeMonthlyMoods(moodsMap = {}, year, monthIndex) {
    const safeMap = isValidBujoState(moodsMap) ? moodsMap : {};
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const monthKey = getMonthKey(new Date(year, monthIndex, 1));
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const days = [];
    let recordedCount = 0;

    for (let day = 1; day <= daysInMonth; day += 1) {
        const dateKey = `${monthKey}-${String(day).padStart(2, '0')}`;
        const rawMood = Object.prototype.hasOwnProperty.call(safeMap, dateKey) ? safeMap[dateKey] : null;
        const mood = typeof rawMood === 'number' && Number.isInteger(rawMood) && BUJO_MOOD_LEVEL_SET.has(rawMood)
            ? rawMood
            : null;
        if (mood !== null) {
            counts[mood] += 1;
            recordedCount += 1;
        }
        days.push({ day, dateKey, mood });
    }

    return {
        monthKey,
        daysInMonth,
        recordedCount,
        counts,
        days
    };
}

const BUJO_TOP_LEVEL_MAPS = Object.freeze([
    'collections',
    'monthlyLogs',
    'habits',
    'finances',
    'futureLog',
    'moods',
    'gratitude'
]);

function resolveUnchangedState(rawState, normalizedState) {
    const isAlreadyShaped =
        isValidBujoState(rawState) &&
        isValidBujoState(rawState.user) &&
        typeof rawState.user.name === 'string' &&
        rawState.user.name.trim().length > 0 &&
        BUJO_TOP_LEVEL_MAPS.every((field) => isValidBujoState(rawState[field]));
    return isAlreadyShaped ? rawState : normalizedState;
}

function clearBujoGratitudeDay(rawState, state, dateKey) {
    if (!Object.prototype.hasOwnProperty.call(state.gratitude, dateKey)) {
        return { ok: true, state: resolveUnchangedState(rawState, state) };
    }
    const nextGratitude = { ...state.gratitude };
    delete nextGratitude[dateKey];
    return {
        ok: true,
        state: {
            ...state,
            gratitude: nextGratitude
        }
    };
}

/**
 * Define ou limpa o humor de um dia especifico de forma imutavel.
 *
 * @param {object} bujoState
 * @param {string} dateKey
 * @param {number|null|undefined} rawMood
 * @returns {{ ok: boolean, error?: string, state: object }}
 */
export function setBujoMood(bujoState, dateKey, rawMood) {
    if (!isValidDayKey(dateKey)) {
        return { ok: false, error: 'Data inválida para o registro de humor.', state: bujoState };
    }

    const state = normalizeBujoState(bujoState);
    if (rawMood === null || rawMood === undefined || rawMood === '') {
        if (!Object.prototype.hasOwnProperty.call(state.moods, dateKey)) {
            return { ok: true, state: resolveUnchangedState(bujoState, state) };
        }
        const nextMoods = { ...state.moods };
        delete nextMoods[dateKey];
        return {
            ok: true,
            state: {
                ...state,
                moods: nextMoods
            }
        };
    }

    if (typeof rawMood !== 'number' || !Number.isInteger(rawMood) || !BUJO_MOOD_LEVEL_SET.has(rawMood)) {
        return { ok: false, error: 'Selecione um nível de humor válido.', state: bujoState };
    }

    return {
        ok: true,
        state: {
            ...state,
            moods: {
                ...state.moods,
                [dateKey]: rawMood
            }
        }
    };
}

/**
 * Define ou limpa as tres linhas de gratidao de um dia especifico de forma imutavel.
 *
 * @param {object} bujoState
 * @param {string} dateKey
 * @param {Array<unknown>|null|undefined} rawItems
 * @returns {{ ok: boolean, error?: string, state: object }}
 */
export function setBujoGratitude(bujoState, dateKey, rawItems) {
    if (!isValidDayKey(dateKey)) {
        return { ok: false, error: 'Data inválida para o registro de gratidão.', state: bujoState };
    }

    const state = normalizeBujoState(bujoState);
    if (rawItems === null || rawItems === undefined) {
        return clearBujoGratitudeDay(bujoState, state, dateKey);
    }

    if (!Array.isArray(rawItems)) {
        return { ok: false, error: 'Formato inválido para o registro de gratidão.', state: bujoState };
    }

    const tuple = normalizeGratitudeItems(rawItems);
    if (tuple.every((item) => !item)) {
        return clearBujoGratitudeDay(bujoState, state, dateKey);
    }

    return {
        ok: true,
        state: {
            ...state,
            gratitude: {
                ...state.gratitude,
                [dateKey]: tuple
            }
        }
    };
}

/**
 * Atualiza o nome do usuario demo no estado do Bullet Journal.
 *
 * @param {object} bujoState
 * @param {unknown} rawName
 * @returns {{ ok: boolean, state: object }}
 */
export function updateBujoUserName(bujoState, rawName) {
    const state = normalizeBujoState(bujoState);
    const cleanName = typeof rawName === 'string' && rawName.trim() ? rawName.trim() : 'Visitante Demo';
    return {
        ok: true,
        state: {
            ...state,
            user: {
                ...state.user,
                name: cleanName
            }
        }
    };
}

/**
 * Reducer puro para a fatia do Bullet Journal.
 *
 * @param {object} state
 * @param {{ type: string, [key: string]: any }} action
 * @returns {object}
 */
export function bujoReducer(state = normalizeBujoState({}), action = {}) {
    switch (action.type) {
        case 'bujo/set':
            return normalizeBujoState(action.bujo);
        case 'bujo/setUserName':
            return updateBujoUserName(state, action.name).state;
        case 'bujo/addLogEntry':
            return addDailyLogEntry(state, action.dateKey, action.entryType, action.text).state;
        case 'bujo/toggleLogEntry':
            return toggleDailyLogEntry(state, action.dateKey, action.index).state;
        case 'bujo/setFutureLog':
            return setFutureLogEntry(state, action.monthKey, action.text).state;
        case 'bujo/addCollection': {
            const current = normalizeBujoState(state);
            const result = addBujoCollection(current.collections, action.name);
            return result.ok ? { ...current, collections: result.collections } : state;
        }
        case 'bujo/deleteCollection':
            return deleteBujoCollection(state, action.name).state;
        case 'bujo/addCollectionItem':
            return addBujoCollectionItem(state, action.collectionName, action.item).state;
        case 'bujo/deleteCollectionItem':
            return deleteBujoCollectionItem(state, action.collectionName, action.index).state;
        case 'bujo/addHabit':
            return addBujoHabit(state, action.monthKey, action.name, action.year, action.monthIndex).state;
        case 'bujo/toggleHabitDay':
            return toggleBujoHabitDay(state, action.monthKey, action.habitName, action.dayIndex).state;
        case 'bujo/addTransaction':
            return addBujoTransaction(state, action.monthKey, action.description, action.amount, action.transactionType).state;
        case 'bujo/deleteTransaction':
            return deleteBujoTransaction(state, action.monthKey, action.index).state;
        case 'bujo/setMood':
        case 'SET_MOOD':
            return setBujoMood(state, action.dateKey, action.mood).state;
        case 'bujo/setGratitude':
        case 'SET_GRATITUDE':
            return setBujoGratitude(state, action.dateKey, action.items).state;
        default:
            return state;
    }
}
