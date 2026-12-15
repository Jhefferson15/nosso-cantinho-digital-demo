import { clearElement, createElement, renderEmptyState } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { formatSyncTimestamp } from '../core/pwa-ui-logic.js';
import { SYNC_STATUS } from '../core/sync-queue-logic.js';
import { closeShellOverlays } from '../router/navigation.js';
import { pwaManager } from '../services/pwa-manager.js';
import { showConfirmDialog, showToast } from './feedback.js';
import { createModalController } from './modal-a11y.js';

const QUEUE_STATUS_META = Object.freeze({
    [SYNC_STATUS.PENDING]: { label: 'Pendente', badgeClass: 'pwa-queue-badge--pending' },
    [SYNC_STATUS.SYNCING]: { label: 'Sincronizando', badgeClass: 'pwa-queue-badge--syncing' },
    [SYNC_STATUS.SYNCED]: { label: 'Sincronizado', badgeClass: 'pwa-queue-badge--synced' },
    [SYNC_STATUS.FAILED]: { label: 'Falhou', badgeClass: 'pwa-queue-badge--failed' }
});

function applyStatusDotTone(dotEl, dotTone) {
    if (!dotEl || !dotEl.classList) return;
    dotEl.classList.remove(
        'status-dot--neutral',
        'status-dot--warning',
        'status-dot--info',
        'status-dot--danger'
    );
    dotEl.classList.add(`status-dot--${dotTone || 'neutral'}`);
}

/**
 * Conecta os indicadores de conectividade, status do shell, prompts PWA e modal de fila de sincronizacao.
 *
 * @param {{
 *   manager?: ReturnType<typeof import('../services/pwa-manager.js').createPwaManager>,
 *   doc?: Document,
 *   signal?: AbortSignal,
 *   notifyToast?: typeof showToast,
 *   confirmDialog?: typeof showConfirmDialog
 * }} [options]
 */
export function initPwaUi(options = {}) {
    const manager = options.manager || pwaManager;
    const doc = options.doc || globalThis.document;
    const notifyToast = options.notifyToast || showToast;
    const confirmDialog = options.confirmDialog || showConfirmDialog;

    if (!doc) {
        return () => {};
    }

    const scope = createEventScope(options.signal);

    // Compatibilidade opcional com mocks legados e novos controles do shell
    const connectivityPill = doc.getElementById('pwa-connectivity-pill');
    const connectivityLabel = doc.getElementById('pwa-connectivity-label');
    const syncOpenBtn = doc.getElementById('pwa-sync-open-btn');
    const syncLabel = doc.getElementById('pwa-sync-label');
    const installHeaderBtn = doc.getElementById('pwa-install-header-btn');

    const shellStatusBtn = doc.getElementById('shell-status-btn');
    const shellStatusDot = doc.getElementById('shell-status-dot');
    const shellStatusText = doc.getElementById('shell-status-text');
    const tabletStatusBtn = doc.getElementById('demo-popover-btn');
    const tabletStatusDot = doc.getElementById('tablet-status-dot');
    const moreStatusDot = doc.getElementById('more-status-dot');
    const moreStatusText = doc.getElementById('more-status-text');
    const demoSyncNowBtn = doc.getElementById('demo-sync-now-btn');
    const demoCheckUpdateBtn = doc.getElementById('demo-check-update-btn');

    const exceptionBanner = doc.getElementById('pwa-exception-banner');
    const exceptionText = doc.getElementById('pwa-exception-text');
    const exceptionRetryBtn = doc.getElementById('pwa-exception-retry-btn');

    const updateBanner = doc.getElementById('pwa-update-banner');
    const updateApplyBtn = doc.getElementById('pwa-update-apply-btn');
    const updateDismissBtn = doc.getElementById('pwa-update-dismiss-btn');

    const installBanner = doc.getElementById('pwa-install-banner');
    const installConfirmBtn = doc.getElementById('pwa-install-confirm-btn');
    const installDismissBtn = doc.getElementById('pwa-install-dismiss-btn');

    const modalEl = doc.getElementById('pwa-status-modal');
    const modalCloseBtn = doc.getElementById('pwa-modal-close-btn');
    const modalConnectivityEl = doc.getElementById('pwa-modal-connectivity');
    const modalSwStatusEl = doc.getElementById('pwa-modal-sw-status');
    const modalInstallStatusEl = doc.getElementById('pwa-modal-install-status');
    const modalSyncBtn = doc.getElementById('pwa-modal-sync-btn');
    const modalClearSyncedBtn = doc.getElementById('pwa-modal-clear-synced-btn');
    const modalDiscardBtn = doc.getElementById('pwa-modal-discard-btn');
    const modalCheckUpdateBtn = doc.getElementById('pwa-modal-check-update-btn');
    const queueListEl = doc.getElementById('pwa-sync-queue-list');

    const modalController = modalEl
        ? createModalController({
            modalElement: modalEl,
            closeButton: modalCloseBtn,
            closeOnBackdrop: true,
            openClass: 'visible',
            hiddenClass: 'hidden',
            signal: scope.signal
        })
        : null;

    let previousOnline = null;
    let previousSyncing = false;
    let previousSyncedAt = null;

    function renderQueueList(queue) {
        if (!queueListEl) return;
        clearElement(queueListEl);

        if (!Array.isArray(queue) || queue.length === 0) {
            renderEmptyState(
                queueListEl,
                'li',
                'log-entry-placeholder',
                'Nenhuma operação registrada na fila local.'
            );
            return;
        }

        const ordered = [...queue].reverse();
        for (const item of ordered) {
            const meta = QUEUE_STATUS_META[item.status] || QUEUE_STATUS_META[SYNC_STATUS.PENDING];
            const badge = createElement(
                'span',
                {
                    className: `pwa-queue-badge ${meta.badgeClass}`,
                    text: meta.label
                },
                doc
            );

            const topRow = createElement(
                'div',
                {
                    className: 'pwa-queue-item-top',
                    children: [
                        createElement('span', { text: item.summary }, doc),
                        badge
                    ]
                },
                doc
            );

            const metaText = `${item.entity} | ${formatSyncTimestamp(item.updatedAt)} | tentativas: ${item.attempts}/${item.maxAttempts}`;
            const metaRow = createElement(
                'div',
                {
                    className: 'pwa-queue-item-meta',
                    children: [
                        createElement('span', { text: metaText }, doc),
                        item.lastError
                            ? createElement('span', { text: item.lastError }, doc)
                            : null
                    ]
                },
                doc
            );

            const li = createElement(
                'li',
                {
                    className: 'pwa-queue-item',
                    children: [topRow, metaRow]
                },
                doc
            );
            queueListEl.appendChild(li);
        }
    }

    function renderState(state) {
        const vm = state.viewModel;
        const shellStatus = vm.shellStatus || {
            tone: 'ok',
            dotTone: 'neutral',
            text: 'Salvo neste dispositivo',
            isException: false,
            showBadge: false,
            bannerKind: null,
            bannerMessage: ''
        };

        if (previousOnline !== null && previousOnline !== state.online) {
            if (state.online) {
                notifyToast('Conexão restabelecida.', 'success');
            } else {
                notifyToast(
                    'Sem conexão: alterações locais serão salvas e enfileiradas para sincronização.',
                    'warning'
                );
            }
        }
        if (
            previousSyncing &&
            !state.isSyncing &&
            state.lastSyncedAt &&
            state.lastSyncedAt !== previousSyncedAt
        ) {
            notifyToast('Operações pendentes sincronizadas com sucesso.', 'success');
        }

        previousOnline = state.online;
        previousSyncing = state.isSyncing;
        previousSyncedAt = state.lastSyncedAt;

        if (connectivityPill && connectivityLabel) {
            connectivityPill.classList.toggle('pwa-pill--online', state.online);
            connectivityPill.classList.toggle('pwa-pill--offline', !state.online);
            connectivityPill.setAttribute('title', vm.connectivity.detail);
        }
        if (connectivityLabel) {
            connectivityLabel.textContent = vm.connectivity.label;
        }

        if (syncOpenBtn && syncLabel) {
            syncOpenBtn.classList.toggle('pwa-pill--pending', vm.sync.status === 'pending');
            syncOpenBtn.classList.toggle('pwa-pill--syncing', vm.sync.status === 'syncing');
            syncOpenBtn.classList.toggle('pwa-pill--error', vm.sync.status === 'error');
        }
        if (syncLabel) {
            syncLabel.textContent = vm.sync.label;
        }

        if (shellStatusBtn) {
            shellStatusBtn.setAttribute('aria-label', `Demonstração e sincronização: ${shellStatus.text}`);
        }
        if (shellStatusText) {
            shellStatusText.textContent = shellStatus.text;
        }
        applyStatusDotTone(shellStatusDot, shellStatus.dotTone);

        if (tabletStatusBtn) {
            tabletStatusBtn.setAttribute('aria-label', `Demonstração e sincronização: ${shellStatus.text}`);
            tabletStatusBtn.setAttribute('title', `Demonstração: ${shellStatus.text}`);
        }
        if (tabletStatusDot) {
            tabletStatusDot.hidden = !shellStatus.showBadge;
            applyStatusDotTone(tabletStatusDot, shellStatus.dotTone);
        }

        if (moreStatusDot) {
            moreStatusDot.hidden = !shellStatus.showBadge;
            applyStatusDotTone(moreStatusDot, shellStatus.dotTone);
        }
        if (moreStatusText) {
            moreStatusText.textContent = shellStatus.text;
        }

        if (demoSyncNowBtn) {
            const canSyncPending = Boolean(vm.sync.canSyncNow && vm.sync.count > 0);
            demoSyncNowBtn.hidden = !canSyncPending;
        }

        if (exceptionBanner) {
            const showException = Boolean(shellStatus.bannerKind && shellStatus.bannerMessage);
            exceptionBanner.hidden = !showException;
            if (showException) {
                exceptionBanner.setAttribute('role', shellStatus.bannerKind === 'error' ? 'alert' : 'status');
                exceptionBanner.classList?.toggle('pwa-prompt-banner--offline', shellStatus.bannerKind === 'offline');
                exceptionBanner.classList?.toggle('pwa-prompt-banner--error', shellStatus.bannerKind === 'error');
                if (exceptionText) {
                    exceptionText.textContent = shellStatus.bannerMessage;
                }
                if (exceptionRetryBtn) {
                    exceptionRetryBtn.hidden = shellStatus.bannerKind !== 'error';
                }
            }
        }

        if (installHeaderBtn) {
            installHeaderBtn.hidden = !vm.canTriggerInstall;
        }

        if (updateBanner) {
            updateBanner.hidden = !vm.showUpdatePrompt;
        }

        if (installBanner) {
            installBanner.hidden = !vm.showInstallPrompt;
        }

        if (modalConnectivityEl) {
            modalConnectivityEl.textContent = vm.connectivity.label;
        }

        if (modalSwStatusEl) {
            if (state.swUpdateAvailable) {
                modalSwStatusEl.textContent = 'Nova versão pronta para aplicar';
            } else if (state.swRegistered) {
                modalSwStatusEl.textContent = 'Ativo';
            } else {
                modalSwStatusEl.textContent = 'Cache do navegador';
            }
        }

        if (modalInstallStatusEl) {
            modalInstallStatusEl.textContent = vm.installStatusText;
        }

        if (modalSyncBtn) {
            modalSyncBtn.disabled = !vm.sync.canSyncNow;
        }
        if (modalClearSyncedBtn) {
            modalClearSyncedBtn.disabled = (state.summary?.synced || 0) === 0;
        }
        if (modalDiscardBtn) {
            modalDiscardBtn.disabled = (state.summary?.total || 0) === 0;
        }

        renderQueueList(state.queue);
    }

    const handleInstallTrigger = async () => {
        const result = await manager.triggerInstall();
        if (result.outcome === 'accepted') {
            notifyToast('Aplicação preparada para instalação no dispositivo.', 'success');
        } else if (result.outcome === 'dismissed') {
            notifyToast('Instalação adiada. Você pode instalar depois no painel Demonstração.', 'info');
        }
    };

    const handleManualSync = async () => {
        const result = await manager.syncNow({ retryFailed: true });
        if (result.offline) {
            notifyToast('Sem conexão no momento. A fila será processada ao ficar online.', 'warning');
        } else if (result.syncedCount > 0 && result.failedCount === 0) {
            notifyToast(`${result.syncedCount} operação(ões) sincronizada(s).`, 'success');
        } else if (result.failedCount > 0) {
            notifyToast(`${result.failedCount} operação(ões) falharam na sincronização.`, 'error');
        } else {
            notifyToast('Nenhuma operação pendente para sincronizar.', 'info');
        }
    };

    const handleCheckUpdates = async () => {
        await manager.checkForUpdates();
        const current = manager.getState();
        if (current.swUpdateAvailable) {
            notifyToast('Nova versão encontrada e pronta para atualizar.', 'info');
        } else {
            notifyToast('Você já está utilizando a versão em cache mais recente.', 'info');
        }
    };

    if (updateApplyBtn) {
        scope.on(updateApplyBtn, 'click', () => {
            const applied = manager.applyUpdate();
            if (applied) {
                notifyToast('Aplicando atualização da aplicação...', 'info');
            }
        });
    }

    if (updateDismissBtn) {
        scope.on(updateDismissBtn, 'click', () => {
            manager.dismissUpdatePrompt();
        });
    }

    if (installConfirmBtn) {
        scope.on(installConfirmBtn, 'click', handleInstallTrigger);
    }

    if (installHeaderBtn) {
        scope.on(installHeaderBtn, 'click', handleInstallTrigger);
    }

    if (installDismissBtn) {
        scope.on(installDismissBtn, 'click', () => {
            manager.dismissInstallPrompt();
        });
    }

    if (demoSyncNowBtn) {
        scope.on(demoSyncNowBtn, 'click', handleManualSync);
    }

    if (exceptionRetryBtn) {
        scope.on(exceptionRetryBtn, 'click', handleManualSync);
    }

    if (demoCheckUpdateBtn) {
        scope.on(demoCheckUpdateBtn, 'click', handleCheckUpdates);
    }

    if (syncOpenBtn && modalController) {
        scope.on(syncOpenBtn, 'click', () => {
            closeShellOverlays({ restoreFocus: false });
            manager.refreshCacheStatus();
            const fallbackTrigger =
                doc.getElementById('shell-status-btn') ||
                doc.getElementById('demo-popover-btn') ||
                syncOpenBtn;
            modalController.open({
                returnFocusTo: fallbackTrigger,
                initialFocus: modalCloseBtn || undefined
            });
        });
    }

    if (modalSyncBtn) {
        scope.on(modalSyncBtn, 'click', handleManualSync);
    }

    if (modalClearSyncedBtn) {
        scope.on(modalClearSyncedBtn, 'click', () => {
            manager.clearSynced();
            notifyToast('Histórico sincronizado removido da fila.', 'info');
        });
    }

    if (modalDiscardBtn) {
        scope.on(modalDiscardBtn, 'click', async () => {
            const current = manager.getState();
            if ((current.summary?.actionable || 0) > 0) {
                const wasOpen = Boolean(modalController?.isOpen?.());
                if (wasOpen) {
                    modalController.close({ restoreFocus: false });
                }
                const confirmed = await confirmDialog({
                    title: 'Limpar fila de sincronização',
                    message: 'Deseja descartar todas as operações pendentes e registradas na fila local?',
                    confirmLabel: 'Limpar fila',
                    cancelLabel: 'Cancelar',
                    danger: true
                });
                if (scope.isAborted()) return;
                if (!confirmed) {
                    if (wasOpen) {
                        modalController.open({ returnFocusTo: syncOpenBtn, initialFocus: modalDiscardBtn });
                    }
                    return;
                }
            }
            manager.discardPending();
            notifyToast('Fila de sincronização limpa.', 'info');
        });
    }

    if (modalCheckUpdateBtn) {
        scope.on(modalCheckUpdateBtn, 'click', handleCheckUpdates);
    }

    manager.subscribe(renderState, { signal: scope.signal });
    renderState(manager.getState());

    return () => scope.dispose();
}
