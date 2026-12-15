import { buildConfirmDialogConfig, normalizeToastOptions } from '../core/ui-feedback-logic.js';
import { createElement } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { createSvgIcon } from './icons.js';
import { createModalController } from './modal-a11y.js';

const MAX_ACTIVE_TOASTS = 4;

const TOAST_ICONS = {
    info: 'info',
    success: 'success',
    warning: 'warning',
    error: 'error'
};

function ensureToastRegion() {
    let region = document.getElementById('app-toast-region');
    if (!region) {
        region = createElement('div', {
            className: 'app-toast-region',
            attrs: {
                id: 'app-toast-region',
                'aria-label': 'Notificações da aplicação'
            }
        });
        document.body.appendChild(region);
    }
    return region;
}

/**
 * Exibe notificacao visual nao bloqueante (substitui window.alert).
 *
 * @param {string} message
 * @param {string|{ type?: string, durationMs?: number }} [options]
 */
export function showToast(message, options = {}) {
    const normalized = normalizeToastOptions(message, options);
    if (!normalized.valid) return null;

    const { config } = normalized;
    const region = ensureToastRegion();

    while (region.children.length >= MAX_ACTIVE_TOASTS) {
        region.firstElementChild?.remove();
    }

    const closeBtn = createElement('button', {
        className: 'app-toast-close',
        attrs: {
            type: 'button',
            'aria-label': 'Fechar notificação'
        },
        children: [createSvgIcon('close', { className: 'icon--20' })]
    });

    const actionConfig = options && typeof options === 'object' ? options.action : null;
    const hasAction = Boolean(
        actionConfig
        && typeof actionConfig.label === 'string'
        && actionConfig.label.trim().length > 0
        && typeof actionConfig.onClick === 'function'
    );

    const actionBtn = hasAction
        ? createElement('button', {
            className: 'app-toast-action',
            attrs: { type: 'button' },
            text: actionConfig.label.trim()
        })
        : null;

    const toastChildren = [
        createSvgIcon(TOAST_ICONS[config.type] || TOAST_ICONS.info, { className: 'app-toast-icon' }),
        createElement('span', {
            className: 'app-toast-message',
            text: config.message
        })
    ];
    if (actionBtn) {
        toastChildren.push(actionBtn);
    }
    toastChildren.push(closeBtn);

    const toast = createElement('div', {
        className: `app-toast app-toast--${config.type}`,
        attrs: {
            role: config.role,
            'aria-live': config.ariaLive,
            'aria-atomic': 'true'
        },
        children: toastChildren
    });

    const toastScope = createEventScope();
    let dismissTimer = null;

    const clearDismissTimer = () => {
        if (dismissTimer) {
            clearTimeout(dismissTimer);
            dismissTimer = null;
        }
    };

    const removeToast = () => {
        clearDismissTimer();
        toastScope.dispose();
        toast.remove();
    };

    const startTimer = () => {
        clearDismissTimer();
        dismissTimer = setTimeout(removeToast, config.durationMs);
    };

    if (actionBtn) {
        toastScope.on(actionBtn, 'click', () => {
            actionConfig.onClick();
            removeToast();
        });
    }
    toastScope.on(closeBtn, 'click', removeToast);
    toastScope.on(toast, 'mouseenter', clearDismissTimer);
    toastScope.on(toast, 'mouseleave', startTimer);
    toastScope.on(toast, 'focusin', clearDismissTimer);
    toastScope.on(toast, 'focusout', startTimer);

    region.appendChild(toast);
    startTimer();
    return toast;
}

let activeDialogCleanup = null;

/**
 * Exibe dialogo modal de confirmacao acessivel retornando Promise<boolean>
 * (substitui window.confirm).
 *
 * @param {string|{ title?: string, message: string, confirmLabel?: string, cancelLabel?: string, danger?: boolean }} options
 * @returns {Promise<boolean>}
 */
export function showConfirmDialog(options) {
    const normalized = buildConfirmDialogConfig(options);
    if (!normalized.valid) {
        return Promise.resolve(false);
    }

    if (typeof activeDialogCleanup === 'function') {
        activeDialogCleanup(false);
    }

    const { config } = normalized;

    return new Promise((resolve) => {
        const triggerElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;

        const cancelBtn = createElement('button', {
            className: 'btn btn--secondary confirm-dialog-btn confirm-dialog-btn--cancel',
            text: config.cancelLabel,
            attrs: { type: 'button' }
        });

        const confirmBtn = createElement('button', {
            className: `btn ${config.danger ? 'btn--danger-solid confirm-dialog-btn--danger' : 'btn--primary confirm-dialog-btn--confirm'} confirm-dialog-btn`,
            text: config.confirmLabel,
            attrs: { type: 'button' }
        });

        const iconEl = createSvgIcon('alert-triangle', {
            className: `confirm-dialog-icon icon--24 ${config.danger ? 'confirm-dialog-icon--danger' : 'confirm-dialog-icon--warning'}`
        });

        const overlay = createElement('div', {
            className: 'confirm-dialog-overlay',
            attrs: {
                role: config.role,
                'aria-modal': 'true',
                'aria-labelledby': 'confirm-dialog-title',
                'aria-describedby': 'confirm-dialog-message'
            },
            children: [
                createElement('div', {
                    className: 'confirm-dialog',
                    children: [
                        createElement('div', {
                            className: 'confirm-dialog-header',
                            children: [
                                iconEl,
                                createElement('h2', {
                                    className: 'confirm-dialog-title',
                                    text: config.title,
                                    attrs: { id: 'confirm-dialog-title' }
                                })
                            ]
                        }),
                        createElement('p', {
                            className: 'confirm-dialog-message',
                            text: config.message,
                            attrs: { id: 'confirm-dialog-message' }
                        }),
                        createElement('div', {
                            className: 'confirm-dialog-actions',
                            children: [cancelBtn, confirmBtn]
                        })
                    ]
                })
            ]
        });

        document.body.appendChild(overlay);

        const dialogScope = createEventScope();
        let settled = false;

        const modalController = createModalController({
            modalElement: overlay,
            onClose: () => finish(false),
            signal: dialogScope.signal
        });

        function finish(result) {
            if (settled) return;
            settled = true;
            activeDialogCleanup = null;
            modalController.close({ restoreFocus: true, triggerCallback: false });
            dialogScope.dispose();
            overlay.remove();
            resolve(result);
        }

        activeDialogCleanup = finish;

        dialogScope.on(cancelBtn, 'click', () => finish(false));
        dialogScope.on(confirmBtn, 'click', () => finish(true));
        dialogScope.on(overlay, 'click', (event) => {
            if (event.target === overlay) {
                finish(false);
            }
        });

        modalController.open({
            returnFocusTo: triggerElement,
            initialFocus: cancelBtn
        });
    });
}
