/**
 * Cria um escopo de ciclo de vida baseado em AbortController para registrar
 * event listeners e callbacks de limpeza que sao removidos em re-renderizacoes
 * ou trocas de rota na SPA.
 *
 * @param {AbortSignal} [parentSignal]
 */
export function createEventScope(parentSignal) {
    const controller = new AbortController();
    const cleanups = new Set();
    let disposed = false;

    const dispose = () => {
        if (disposed) return;
        disposed = true;
        if (parentSignal) {
            parentSignal.removeEventListener('abort', dispose);
        }
        controller.abort();
        for (const fn of cleanups) {
            try {
                fn();
            } catch {
                // Evita que erro em um cleanup impeca os demais
            }
        }
        cleanups.clear();
    };

    if (parentSignal) {
        if (parentSignal.aborted) {
            dispose();
        } else {
            parentSignal.addEventListener('abort', dispose, { once: true });
        }
    }

    return {
        signal: controller.signal,
        isAborted: () => disposed || controller.signal.aborted,
        on: (target, type, handler, options) => {
            if (!target || typeof target.addEventListener !== 'function' || disposed) {
                return;
            }
            const opts = typeof options === 'boolean'
                ? { capture: options, signal: controller.signal }
                : { ...(options || {}), signal: controller.signal };
            target.addEventListener(type, handler, opts);
        },
        onDispose: (fn) => {
            if (typeof fn !== 'function') {
                return () => {};
            }
            if (disposed) {
                fn();
                return () => {};
            }
            cleanups.add(fn);
            return () => cleanups.delete(fn);
        },
        createChildScope: () => createEventScope(controller.signal),
        dispose
    };
}
