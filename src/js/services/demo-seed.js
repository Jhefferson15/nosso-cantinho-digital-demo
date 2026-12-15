import { createHabitTrackerArray, getDayKey, getLastNMonths, getMonthKey } from '../core/bujo-logic.js';
import { createEntityRepository, resolveStorageDriver } from '../repositories/storage-repository.js';

export const BUJO_STORAGE_KEY = 'nossoBujo';
export const PLANS_STORAGE_KEY = 'ourPlans';
export const MOMENTS_STORAGE_KEY = 'nossoMoments';

function buildHabitRow(year, monthIndex, activePatternDays) {
    const days = createHabitTrackerArray(year, monthIndex);
    for (const dayNumber of activePatternDays) {
        const index = dayNumber - 1;
        if (index >= 0 && index < days.length) {
            days[index] = true;
        }
    }
    return days;
}

/**
 * Cria o seed ficticio inicial do Bullet Journal ancorado na data de referencia.
 *
 * @param {Date} referenceDate
 * @returns {object}
 */
export function createInitialBujoData(referenceDate = new Date()) {
    const year = referenceDate.getFullYear();
    const monthIndex = referenceDate.getMonth();
    const currentMonthKey = getMonthKey(referenceDate);
    const todayKey = getDayKey(referenceDate);

    const yesterday = new Date(referenceDate);
    yesterday.setDate(referenceDate.getDate() - 1);
    const yesterdayKey = getDayKey(yesterday);

    const currentDay = referenceDate.getDate();
    const sampleCompletedDays = (step) => {
        const result = [];
        for (let d = 1; d <= currentDay; d += step) {
            result.push(d);
        }
        return result;
    };

    const finances = {};
    const months = getLastNMonths(referenceDate, 6);
    const sampleBalances = [
        [
            { description: 'Salário Demo', amount: 4200, type: 'income' },
            { description: 'Moradia e contas', amount: 1850, type: 'expense' },
            { description: 'Mercado mensal', amount: 780, type: 'expense' }
        ],
        [
            { description: 'Salário Demo', amount: 4200, type: 'income' },
            { description: 'Projeto Freelance', amount: 950, type: 'income' },
            { description: 'Moradia e contas', amount: 1890, type: 'expense' },
            { description: 'Viagem curta', amount: 640, type: 'expense' }
        ],
        [
            { description: 'Salário Demo', amount: 4200, type: 'income' },
            { description: 'Moradia e contas', amount: 1860, type: 'expense' },
            { description: 'Cursos e livros', amount: 320, type: 'expense' },
            { description: 'Lazer', amount: 410, type: 'expense' }
        ],
        [
            { description: 'Salário Demo', amount: 4400, type: 'income' },
            { description: 'Moradia e contas', amount: 1880, type: 'expense' },
            { description: 'Supermercado', amount: 810, type: 'expense' }
        ],
        [
            { description: 'Salário Demo', amount: 4400, type: 'income' },
            { description: 'Consultoria UI', amount: 1100, type: 'income' },
            { description: 'Moradia e contas', amount: 1920, type: 'expense' },
            { description: 'Equipamento de estudo', amount: 650, type: 'expense' }
        ],
        [
            { description: 'Salário Demo', amount: 4400, type: 'income' },
            { description: 'Supermercado', amount: 690, type: 'expense' },
            { description: 'Transporte', amount: 260, type: 'expense' },
            { description: 'Assinaturas digitais', amount: 120, type: 'expense' }
        ]
    ];

    months.forEach((monthDate, idx) => {
        finances[getMonthKey(monthDate)] = sampleBalances[idx].map((trx) => ({ ...trx }));
    });

    const nextMonth1 = new Date(year, monthIndex + 1, 1);
    const nextMonth2 = new Date(year, monthIndex + 2, 1);

    const sampleMoodPattern = [4, 3, 4, 2, 3, 4, 1, 3, 4, 2, 3, 4, 3, 2];
    const moods = {};
    for (let offset = 0; offset < sampleMoodPattern.length; offset += 1) {
        const moodDate = new Date(year, monthIndex, currentDay - offset);
        moods[getDayKey(moodDate)] = sampleMoodPattern[offset];
    }

    return {
        user: { name: 'Visitante Demo' },
        collections: {
            'Livros para Ler': ['O Senhor dos Anéis', 'Duna', 'Código Limpo'],
            'Filmes e Séries': ['A Origem', 'Interestelar', 'Studio Ghibli'],
            'Ideias de Projetos': ['Portfólio interativo', 'Painel de hábitos offline'],
            'Roteiros de Viagem': ['Serra da Mantiqueira', 'Litoral Norte', 'Ouro Preto']
        },
        monthlyLogs: {
            [todayKey]: [
                { type: '• Tarefa', text: 'Revisar planejamento semanal', completed: true },
                { type: 'o Evento', text: 'Pausa para caminhada no parque', completed: false },
                { type: '– Nota', text: 'Explorar os gráficos e coleções no modo demo', completed: false }
            ],
            [yesterdayKey]: [
                { type: '• Tarefa', text: 'Atualizar registros financeiros do mês', completed: true },
                { type: '• Tarefa', text: 'Organizar lista de leitura', completed: true }
            ]
        },
        habits: {
            [currentMonthKey]: {
                'Leitura (20 min)': buildHabitRow(year, monthIndex, sampleCompletedDays(2)),
                'Hidratação': buildHabitRow(year, monthIndex, sampleCompletedDays(1)),
                'Caminhada': buildHabitRow(year, monthIndex, sampleCompletedDays(3)),
                'Estudos': buildHabitRow(year, monthIndex, sampleCompletedDays(2))
            }
        },
        finances,
        futureLog: {
            [currentMonthKey]: 'Consolidar metas do trimestre e manter rotina de estudos.',
            [getMonthKey(nextMonth1)]: 'Planejar viagem de fim de semana e revisar orçamento.',
            [getMonthKey(nextMonth2)]: 'Iniciar novo ciclo de leituras técnicas e projetos.'
        },
        moods,
        gratitude: {
            [todayKey]: [
                'Café passado com calma antes de começar o dia',
                'Caminhada leve ao ar livre durante a tarde',
                'Avançar na leitura do capítulo de hoje'
            ],
            [yesterdayKey]: [
                'Conversa tranquila no fim da tarde',
                'Organizar as metas da semana no caderno',
                ''
            ]
        }
    };
}

/**
 * Cria o seed ficticio inicial da lista de planos e metas.
 *
 * @param {Date} referenceDate
 * @returns {Array<object>}
 */
export function createInitialPlansData(referenceDate = new Date()) {
    const nextMonth = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 15);
    const inTwoMonths = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 2, 20);
    const baseId = 1700000000000;

    return [
        {
            id: baseId + 1,
            text: 'Roteiro de viagem de fim de semana',
            completed: false,
            targetDate: getDayKey(nextMonth),
            subtasks: [
                { id: baseId + 101, text: 'Pesquisar hospedagem e trajeto', completed: true },
                { id: baseId + 102, text: 'Definir orçamento estimado', completed: true },
                { id: baseId + 103, text: 'Montar checklist de bagagem', completed: false },
                { id: baseId + 104, text: 'Reservar passeios locais', completed: false }
            ]
        },
        {
            id: baseId + 2,
            text: 'Trilha de estudos em JavaScript e Testes',
            completed: false,
            targetDate: getDayKey(inTwoMonths),
            subtasks: [
                { id: baseId + 201, text: 'Modularizar regras de negocio puras', completed: true },
                { id: baseId + 202, text: 'Escrever testes com node:test', completed: true },
                { id: baseId + 203, text: 'Configurar workflow de CI', completed: false }
            ]
        },
        {
            id: baseId + 3,
            text: 'Organizar horta de temperos na varanda',
            completed: true,
            targetDate: null,
            subtasks: []
        }
    ];
}

/**
 * Cria o seed ficticio inicial de momentos com imagens WebP locais.
 *
 * @returns {Array<object>}
 */
export function createInitialMomentsData() {
    return [
        {
            id: 1,
            imageUrl: './assets/img/momentos/momento-1.webp',
            caption: 'Pausa tranquila para o café da manhã',
            likes: 3,
            comments: ['Iluminação perfeita para começar o dia']
        },
        {
            id: 2,
            imageUrl: './assets/img/momentos/momento-2.webp',
            caption: 'Caminhada matinal pela trilha do parque',
            likes: 5,
            comments: []
        },
        {
            id: 3,
            imageUrl: './assets/img/momentos/momento-3.webp',
            caption: 'Pôr do sol colorido no fim da tarde',
            likes: 4,
            comments: []
        },
        {
            id: 4,
            imageUrl: './assets/img/momentos/momento-4.webp',
            caption: 'Sessão de planejamento semanal no caderno',
            likes: 2,
            comments: []
        }
    ];
}

/**
 * Obtem referencia segura ao localStorage quando disponivel.
 *
 * @param {Storage|null|undefined} explicitStorage
 * @returns {Storage|null}
 */
export function getSafeStorage(explicitStorage) {
    if (explicitStorage !== undefined) {
        return explicitStorage;
    }
    try {
        return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
    } catch {
        return null;
    }
}

/**
 * Le uma chave do storage ou semeia os dados iniciais caso esteja vazia ou invalida.
 *
 * @template T
 * @param {Storage|null} storage
 * @param {string} key
 * @param {() => T} seedFactory
 * @param {(parsed: unknown) => boolean} [isValid]
 * @returns {T}
 */
export function readOrSeedStorage(storage, key, seedFactory, isValid = (val) => Boolean(val)) {
    const repo = createEntityRepository({
        key,
        driver: resolveStorageDriver(storage),
        seedFactory,
        validate: isValid
    });
    return repo.read();
}

/**
 * Garante que todos os modulos de demonstracao possuam seed inicial quando vazios.
 *
 * @param {Storage|null} [explicitStorage]
 * @param {Date} [referenceDate]
 */
export function ensureDemoData(explicitStorage, referenceDate = new Date()) {
    const storage = getSafeStorage(explicitStorage);
    const bujo = readOrSeedStorage(
        storage,
        BUJO_STORAGE_KEY,
        () => createInitialBujoData(referenceDate),
        (val) => Boolean(val && typeof val === 'object' && !Array.isArray(val))
    );
    const plans = readOrSeedStorage(
        storage,
        PLANS_STORAGE_KEY,
        () => createInitialPlansData(referenceDate),
        (val) => Array.isArray(val) && val.length > 0
    );
    const moments = readOrSeedStorage(
        storage,
        MOMENTS_STORAGE_KEY,
        () => createInitialMomentsData(),
        (val) => Array.isArray(val) && val.length > 0
    );
    return { bujo, plans, moments };
}

/**
 * Restaura todos os dados da demonstracao no storage para o estado ficticio inicial.
 *
 * @param {Storage|null} [explicitStorage]
 * @param {Date} [referenceDate]
 */
export function resetAllDemoData(explicitStorage, referenceDate = new Date()) {
    const storage = getSafeStorage(explicitStorage);
    const bujo = createInitialBujoData(referenceDate);
    const plans = createInitialPlansData(referenceDate);
    const moments = createInitialMomentsData();

    if (storage) {
        storage.setItem(BUJO_STORAGE_KEY, JSON.stringify(bujo));
        storage.setItem(PLANS_STORAGE_KEY, JSON.stringify(plans));
        storage.setItem(MOMENTS_STORAGE_KEY, JSON.stringify(moments));
    }

    return { bujo, plans, moments };
}
