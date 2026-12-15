import { getNextFocusTrapIndex } from '../core/a11y-logic.js';

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(', ');

/**
 * Retorna os elementos visiveis e focaveis dentro de um container.
 *
 * @param {HTMLElement} container
 * @returns {HTMLElement[]}
 */
export function getFocusableElements(container) {
    if (!container) return [];
    return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => {
        if (el.closest('[hidden], .hidden')) return false;
        const style = window.getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden';
    });
}

/**
 * Controlador reutilizavel de acessibilidade para modais, lightboxes e dialogos:
 * gerencia foco inicial, aprisionamento de Tab, Escape para fechar, clique no backdrop,
 * botao de fechamento e retorno de foco.
 *
 * @param {{
 *   modalElement: HTMLElement,
 *   onClose?: () => void,
 *   onKeyDown?: (event: KeyboardEvent) => void,
 *   closeButton?: HTMLElement|null,
 *   closeOnBackdrop?: boolean,
 *   openClass?: string|null,
 *   hiddenClass?: string|null,
 *   signal?: AbortSignal
 * }} config
 */
const IGNORED_INERT_TAGS = new Set(['SCRIPT', 'STYLE', 'LINK']);
let openDialogCount = 0;

function collectBackgroundSiblings(modalElement) {
    const body = globalThis.document?.body;
    if (!body || !modalElement) return [];

    const targets = [];
    let current = modalElement;
    while (current && current !== body) {
        const parent = current.parentNode;
        if (!parent || !parent.children) break;
        for (const sibling of Array.from(parent.children)) {
            if (sibling === current) continue;
            if (sibling.id === 'app-toast-region') continue;
            if (IGNORED_INERT_TAGS.has(sibling.tagName)) continue;
            targets.push(sibling);
        }
        current = parent;
    }
    return targets;
}

export function createModalController({
    modalElement,
    onClose,
    onKeyDown,
    closeButton = null,
    closeOnBackdrop = false,
    openClass = null,
    hiddenClass = null,
    signal
}) {
    let returnFocusElement = null;
    let isOpen = false;
    let keydownController = null;
    let internalController = new AbortController();
    let destroyed = false;
    let inertBackups = [];

    function applyBackgroundInert() {
        const siblings = collectBackgroundSiblings(modalElement);
        inertBackups = siblings.map((el) => ({
            el,
            hadInert: typeof el.hasAttribute === 'function' ? el.hasAttribute('inert') : false,
            prevVal: typeof el.getAttribute === 'function' ? el.getAttribute('inert') : null
        }));
        for (const { el } of inertBackups) {
            if (typeof el.setAttribute === 'function') {
                el.setAttribute('inert', '');
            }
        }
        if (openDialogCount === 0) {
            document.body?.classList?.add('has-dialog');
        }
        openDialogCount += 1;
    }

    function restoreBackgroundInert() {
        for (const { el, hadInert, prevVal } of inertBackups) {
            if (hadInert && typeof el.setAttribute === 'function') {
                el.setAttribute('inert', prevVal ?? '');
            } else if (typeof el.removeAttribute === 'function') {
                el.removeAttribute('inert');
            }
        }
        inertBackups = [];
        openDialogCount = Math.max(0, openDialogCount - 1);
        if (openDialogCount === 0) {
            document.body?.classList?.remove('has-dialog');
        }
    }

    function applyVisibility(visible) {
        if (openClass) {
            modalElement.classList.toggle(openClass, visible);
        }
        if (hiddenClass) {
            modalElement.classList.toggle(hiddenClass, !visible);
        }
    }

    function handleKeyDown(event) {
        if (!isOpen || destroyed) return;

        if (!document.body.contains(modalElement)) {
            close({ restoreFocus: false });
            return;
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            close({ restoreFocus: true });
            return;
        }

        if (event.key === 'Tab') {
            const focusables = getFocusableElements(modalElement);
            if (focusables.length === 0) {
                event.preventDefault();
                modalElement.focus();
                return;
            }
            const currentIndex = focusables.indexOf(document.activeElement);
            const nextIndex = getNextFocusTrapIndex(currentIndex, event.shiftKey, focusables.length);
            event.preventDefault();
            focusables[nextIndex]?.focus();
            return;
        }

        if (typeof onKeyDown === 'function') {
            onKeyDown(event);
        }
    }

    function open({ returnFocusTo, initialFocus } = {}) {
        if (destroyed) return;
        returnFocusElement = returnFocusTo || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
        if (!isOpen) {
            isOpen = true;
            applyBackgroundInert();
            keydownController = new AbortController();
            document.addEventListener('keydown', handleKeyDown, {
                capture: true,
                signal: keydownController.signal
            });
        }
        applyVisibility(true);
        modalElement.setAttribute('aria-hidden', 'false');

        const focusTarget = initialFocus || getFocusableElements(modalElement)[0] || modalElement;
        if (focusTarget && typeof focusTarget.focus === 'function') {
            if (!focusTarget.hasAttribute('tabindex') && focusTarget === modalElement) {
                modalElement.setAttribute('tabindex', '-1');
            }
            focusTarget.focus();
        }
    }

    function close({ restoreFocus = true, triggerCallback = true } = {}) {
        if (!isOpen) return;
        isOpen = false;
        if (keydownController) {
            keydownController.abort();
            keydownController = null;
        }
        applyVisibility(false);
        modalElement.setAttribute('aria-hidden', 'true');
        restoreBackgroundInert();

        if (triggerCallback && typeof onClose === 'function') {
            onClose();
        }

        if (
            restoreFocus &&
            returnFocusElement &&
            returnFocusElement.isConnected &&
            typeof returnFocusElement.focus === 'function'
        ) {
            returnFocusElement.focus();
        }
        returnFocusElement = null;
    }

    function destroy() {
        if (destroyed) return;
        destroyed = true;
        if (signal) {
            signal.removeEventListener('abort', destroy);
        }
        internalController.abort();
        close({ restoreFocus: false, triggerCallback: false });
    }

    if (closeButton && modalElement) {
        closeButton.addEventListener(
            'click',
            () => close({ restoreFocus: true }),
            { signal: internalController.signal }
        );
    }

    if (closeOnBackdrop && modalElement) {
        modalElement.addEventListener(
            'click',
            (event) => {
                if (event.target === modalElement) {
                    close({ restoreFocus: true });
                }
            },
            { signal: internalController.signal }
        );
    }

    if (signal) {
        if (signal.aborted) {
            destroy();
        } else {
            signal.addEventListener('abort', destroy, { once: true });
        }
    }

    return {
        open,
        close,
        destroy,
        isOpen: () => isOpen
    };
}
