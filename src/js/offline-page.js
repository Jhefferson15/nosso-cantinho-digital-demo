/**
 * Inicializa a pagina de fallback offline para reagir ao retorno da conectividade.
 *
 * @param {{
 *   doc?: Document,
 *   win?: Window,
 *   nav?: Navigator,
 *   reload?: () => void
 * }} [options]
 */
export function initOfflineFallbackPage(options = {}) {
    const doc = options.doc || globalThis.document;
    const win = options.win || globalThis.window;
    const nav = options.nav || globalThis.navigator;
    const reload = options.reload || (() => win?.location?.reload?.());

    if (!doc || !win) {
        return () => {};
    }

    const statusEl = doc.getElementById('offline-connection-status');
    const retryBtn = doc.getElementById('offline-retry-btn');

    const updateStatus = () => {
        if (!statusEl) return;
        const isOnline = nav?.onLine !== false;
        statusEl.textContent = isOnline
            ? 'Conexão restabelecida. Clique em "Tentar novamente" para retomar a navegação.'
            : 'Estado atual: Offline. Assim que a conexão retornar, você poderá recarregar ou abrir o aplicativo.';
    };

    const controller = new AbortController();
    const { signal } = controller;

    if (retryBtn) {
        retryBtn.addEventListener('click', () => reload(), { signal });
    }
    win.addEventListener('online', updateStatus, { signal });
    win.addEventListener('offline', updateStatus, { signal });

    updateStatus();

    return () => controller.abort();
}

if (typeof globalThis.document !== 'undefined' && typeof globalThis.window !== 'undefined') {
    globalThis.document.addEventListener('DOMContentLoaded', () => {
        initOfflineFallbackPage();
    }, { once: true });
}
