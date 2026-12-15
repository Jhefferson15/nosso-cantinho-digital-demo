export const TOAST_TYPES = new Set(['info', 'success', 'error', 'warning']);

const DEFAULT_DURATION_MS = 4000;
const LONG_DURATION_MS = 7000;
const MIN_DURATION_MS = 1500;
const MAX_DURATION_MS = 15000;

/**
 * Normaliza configuracoes de notificacao toast para interface e leitores de tela.
 *
 * @param {string} rawMessage
 * @param {string|{ type?: string, durationMs?: number }} [options]
 * @returns {{ valid: boolean, config?: { message: string, type: 'info'|'success'|'error'|'warning', durationMs: number, role: 'alert'|'status', ariaLive: 'assertive'|'polite' } }}
 */
export function normalizeToastOptions(rawMessage, options = {}) {
    const message = typeof rawMessage === 'string' ? rawMessage.trim() : '';
    if (!message) {
        return { valid: false };
    }

    const opts = typeof options === 'string' ? { type: options } : (options || {});
    const type = TOAST_TYPES.has(opts.type) ? opts.type : 'info';

    const hasExplicitDuration = opts.durationMs !== undefined && opts.durationMs !== null;
    const parsedDuration = hasExplicitDuration ? Number(opts.durationMs) : Number.NaN;
    const defaultForType = type === 'error' || type === 'warning' ? LONG_DURATION_MS : DEFAULT_DURATION_MS;
    const durationMs = Number.isFinite(parsedDuration)
        ? Math.min(MAX_DURATION_MS, Math.max(MIN_DURATION_MS, Math.round(parsedDuration)))
        : defaultForType;

    const isError = type === 'error';

    return {
        valid: true,
        config: {
            message,
            type,
            durationMs,
            role: isError ? 'alert' : 'status',
            ariaLive: isError ? 'assertive' : 'polite'
        }
    };
}

/**
 * Normaliza configuracoes de dialogo de confirmacao substituindo window.confirm.
 *
 * @param {string|{ title?: string, message?: string, confirmLabel?: string, cancelLabel?: string, danger?: boolean }} options
 * @returns {{ valid: boolean, config?: { title: string, message: string, confirmLabel: string, cancelLabel: string, danger: boolean, role: 'alertdialog' } }}
 */
export function buildConfirmDialogConfig(options) {
    const opts = typeof options === 'string' ? { message: options } : (options || {});
    const message = typeof opts.message === 'string' ? opts.message.trim() : '';

    if (!message) {
        return { valid: false };
    }

    const title = typeof opts.title === 'string' && opts.title.trim()
        ? opts.title.trim()
        : 'Confirmar ação';
    const confirmLabel = typeof opts.confirmLabel === 'string' && opts.confirmLabel.trim()
        ? opts.confirmLabel.trim()
        : 'Confirmar';
    const cancelLabel = typeof opts.cancelLabel === 'string' && opts.cancelLabel.trim()
        ? opts.cancelLabel.trim()
        : 'Cancelar';

    return {
        valid: true,
        config: {
            title,
            message,
            confirmLabel,
            cancelLabel,
            danger: Boolean(opts.danger),
            role: 'alertdialog'
        }
    };
}
