export const PWA_SW_MESSAGES = Object.freeze({
    SKIP_WAITING: 'SKIP_WAITING',
    SW_ACTIVATED: 'SW_ACTIVATED',
    SYNC_QUEUE_TRIGGER: 'SYNC_QUEUE_TRIGGER',
    GET_CACHE_STATUS: 'GET_CACHE_STATUS',
    CACHE_STATUS: 'CACHE_STATUS'
});

const VALID_SW_MESSAGE_TYPES = new Set(Object.values(PWA_SW_MESSAGES));

/**
 * Valida mensagens trocadas com o Service Worker por whitelist de tipos.
 *
 * @param {unknown} data
 * @returns {{ valid: boolean, type?: string, version?: string, tag?: string }}
 */
export function validateSwMessage(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        return { valid: false };
    }
    const type = typeof data.type === 'string' ? data.type.trim() : '';
    if (!VALID_SW_MESSAGE_TYPES.has(type)) {
        return { valid: false };
    }
    return {
        valid: true,
        type,
        version: typeof data.version === 'string' ? data.version.slice(0, 32) : undefined,
        tag: typeof data.tag === 'string' ? data.tag.slice(0, 64) : undefined
    };
}

/**
 * Formata resumo textual de pendencias da fila de sincronizacao.
 *
 * @param {{ pending?: number, syncing?: number, synced?: number, failed?: number }} [summary]
 * @param {{ online?: boolean, isSyncing?: boolean }} [options]
 * @returns {{ status: 'syncing'|'error'|'pending'|'idle', label: string, count: number, canSyncNow: boolean }}
 */
export function formatSyncQueueIndicator(summary = {}, options = {}) {
    const pending = Number(summary?.pending) || 0;
    const syncing = Number(summary?.syncing) || 0;
    const failed = Number(summary?.failed) || 0;
    const online = options.online !== false;
    const isSyncing = Boolean(options.isSyncing) || syncing > 0;
    const actionable = pending + failed;

    if (isSyncing) {
        return {
            status: 'syncing',
            label: 'Sincronizando...',
            count: actionable + syncing,
            canSyncNow: false
        };
    }

    if (failed > 0) {
        const suffix = failed === 1 ? 'falha na fila' : 'falhas na fila';
        return {
            status: 'error',
            label: `${failed} ${suffix}`,
            count: actionable,
            canSyncNow: online
        };
    }

    if (pending > 0) {
        const itemLabel = pending === 1 ? '1 pendente' : `${pending} pendentes`;
        return {
            status: 'pending',
            label: online ? `${itemLabel} (pronta)` : `${itemLabel} (offline)`,
            count: pending,
            canSyncNow: online
        };
    }

    return {
        status: 'idle',
        label: 'Fila limpa',
        count: 0,
        canSyncNow: false
    };
}

/**
 * Constroi o modelo de visualizacao dos indicadores e prompts PWA.
 *
 * @param {{
 *   online?: boolean,
 *   isSyncing?: boolean,
 *   queueSummary?: { pending?: number, syncing?: number, synced?: number, failed?: number },
 *   swUpdateAvailable?: boolean,
 *   updateDismissed?: boolean,
 *   canInstall?: boolean,
 *   isStandalone?: boolean,
 *   installDismissed?: boolean
 * }} [state]
 */
export function buildConnectivityViewModel(state = {}) {
    const online = state.online !== false;
    const isStandalone = Boolean(state.isStandalone);
    const canInstall = Boolean(state.canInstall);
    const sync = formatSyncQueueIndicator(state.queueSummary, {
        online,
        isSyncing: state.isSyncing
    });

    let installStatusText = 'Instalação pelo menu do navegador quando suportado';
    if (isStandalone) {
        installStatusText = 'Aplicação em execução no modo instalado';
    } else if (canInstall) {
        installStatusText = 'Pronto para instalar no dispositivo';
    }

    const pendingCount = Number(state.queueSummary?.pending) || 0;
    let shellStatus;
    if (!online) {
        shellStatus = {
            tone: 'offline',
            dotTone: 'danger',
            text: 'Offline',
            isException: true,
            showBadge: true,
            bannerKind: 'offline',
            bannerMessage: 'Sem conexão. Suas alterações ficam salvas neste dispositivo.'
        };
    } else if (sync.status === 'error') {
        shellStatus = {
            tone: 'error',
            dotTone: 'danger',
            text: 'Falha na sincronização',
            isException: true,
            showBadge: true,
            bannerKind: 'error',
            bannerMessage: 'Não foi possível sincronizar as alterações locais.'
        };
    } else if (sync.status === 'syncing') {
        shellStatus = {
            tone: 'syncing',
            dotTone: 'info',
            text: 'Sincronizando...',
            isException: false,
            showBadge: false,
            bannerKind: null,
            bannerMessage: ''
        };
    } else if (sync.status === 'pending') {
        const countText = pendingCount === 1 ? '1 alteração pendente' : `${pendingCount} alterações pendentes`;
        shellStatus = {
            tone: 'pending',
            dotTone: 'warning',
            text: countText,
            isException: false,
            showBadge: true,
            bannerKind: null,
            bannerMessage: ''
        };
    } else {
        shellStatus = {
            tone: 'ok',
            dotTone: 'neutral',
            text: 'Salvo neste dispositivo',
            isException: false,
            showBadge: false,
            bannerKind: null,
            bannerMessage: ''
        };
    }

    return {
        online,
        connectivity: {
            status: online ? 'online' : 'offline',
            label: online ? 'Online' : 'Offline',
            detail: online
                ? 'Conectado: cache ativo e sincronização automática habilitada.'
                : 'Sem conexão: operando com cache local e fila de sincronização.'
        },
        sync,
        shellStatus,
        showUpdatePrompt: Boolean(state.swUpdateAvailable && !state.updateDismissed),
        showInstallPrompt: Boolean(canInstall && !isStandalone && !state.installDismissed),
        canTriggerInstall: Boolean(canInstall && !isStandalone),
        installStatusText
    };
}

/**
 * Formata um timestamp ISO para exibicao compacta em lista de fila.
 *
 * @param {string} isoString
 * @returns {string}
 */
export function formatSyncTimestamp(isoString) {
    if (typeof isoString !== 'string' || !isoString.trim()) {
        return '--/-- --:--';
    }
    const ms = Date.parse(isoString);
    if (!Number.isFinite(ms)) {
        return '--/-- --:--';
    }
    const d = new Date(ms);
    const day = String(d.getUTCDate()).padStart(2, '0');
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const hours = String(d.getUTCHours()).padStart(2, '0');
    const minutes = String(d.getUTCMinutes()).padStart(2, '0');
    return `${day}/${month} ${hours}:${minutes} UTC`;
}
