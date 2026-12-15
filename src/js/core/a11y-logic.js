/**
 * Calcula o proximo indice de aba para navegacao por teclado (WAI-ARIA Tabs Pattern).
 *
 * @param {number} currentIndex
 * @param {string} key
 * @param {number} total
 * @param {{ orientation?: 'horizontal'|'vertical'|'both' }} [options]
 * @returns {number|null}
 */
export function getNextTabIndex(currentIndex, key, total, options = {}) {
    if (!Number.isInteger(total) || total <= 0) {
        return null;
    }

    const orientation = options.orientation || 'horizontal';
    const safeIndex = Number.isInteger(currentIndex) && currentIndex >= 0 && currentIndex < total
        ? currentIndex
        : 0;

    const allowHorizontal = orientation === 'horizontal' || orientation === 'both';
    const allowVertical = orientation === 'vertical' || orientation === 'both';

    if ((allowHorizontal && key === 'ArrowRight') || (allowVertical && key === 'ArrowDown')) {
        return (safeIndex + 1) % total;
    }

    if ((allowHorizontal && key === 'ArrowLeft') || (allowVertical && key === 'ArrowUp')) {
        return (safeIndex - 1 + total) % total;
    }

    if (key === 'Home') {
        return 0;
    }

    if (key === 'End') {
        return total - 1;
    }

    return null;
}

/**
 * Calcula o proximo indice dentro de um ciclo de foco de modal (Focus Trap).
 *
 * @param {number} currentIndex
 * @param {boolean} shiftKey
 * @param {number} total
 * @returns {number}
 */
export function getNextFocusTrapIndex(currentIndex, shiftKey, total) {
    if (!Number.isInteger(total) || total <= 0) {
        return -1;
    }

    if (!Number.isInteger(currentIndex) || currentIndex < 0 || currentIndex >= total) {
        return shiftKey ? total - 1 : 0;
    }

    return shiftKey
        ? (currentIndex - 1 + total) % total
        : (currentIndex + 1) % total;
}

/**
 * Mapeia tecla pressionada no visualizador de midia para navegacao ou fechamento.
 *
 * @param {string} key
 * @returns {'close'|'prev'|'next'|null}
 */
export function resolveLightboxKeyAction(key) {
    if (key === 'Escape') return 'close';
    if (key === 'ArrowLeft') return 'prev';
    if (key === 'ArrowRight') return 'next';
    return null;
}
