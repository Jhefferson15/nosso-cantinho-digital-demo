import { createElement, renderSafeHtml } from '../core/dom-helpers.js';
import { AppError, ERROR_CODES } from '../core/errors.js';
import { createEventScope } from '../core/lifecycle.js';
import { createLogger } from '../core/logger.js';
import { setPagePrimaryAction } from '../router/navigation.js';
import { appState } from '../services/app-store.js';
import { hydrateArt } from './art.js';
import { createErrorBoundary } from './error-boundary.js';
import { hydrateIcons } from './icons.js';
import { createTabController } from './tabs.js';

const logger = createLogger('journal');
const JOURNAL_TAB_STORAGE_KEY = 'cantinho.journalTab';

export const ALLOWED_BUJO_VIEWS = new Set([
    'dashboard',
    'log',
    'future-log',
    'collections',
    'habits',
    'finances'
]);

function readStoredJournalTab() {
    try {
        const stored = globalThis.sessionStorage?.getItem?.(JOURNAL_TAB_STORAGE_KEY);
        return isValidBujoView(stored) ? stored : null;
    } catch {
        return null;
    }
}

function writeStoredJournalTab(view) {
    if (!isValidBujoView(view)) return;
    try {
        globalThis.sessionStorage?.setItem?.(JOURNAL_TAB_STORAGE_KEY, view);
    } catch {
        // Ignora ambientes sem sessionStorage disponivel
    }
}

/**
 * Valida se o nome da visao interna do Bullet Journal pertence a whitelist permitida.
 *
 * @param {unknown} view
 * @returns {boolean}
 */
export function isValidBujoView(view) {
    return typeof view === 'string' && ALLOWED_BUJO_VIEWS.has(view);
}

function renderBujoStatusCard(container, message) {
    const card = createElement('div', {
        className: 'bujo-card',
        children: [createElement('p', { text: message })]
    });
    container.replaceChildren(card);
}

const loadViewCss = (view, fetchSignal) => {
    const oldLink = document.getElementById('bujo-module-css');
    if (oldLink) {
        oldLink.remove();
    }

    const cssPath = `./src/css/bujo/${view}.css`;
    const link = document.createElement('link');
    link.id = 'bujo-module-css';
    link.rel = 'stylesheet';
    link.href = cssPath;

    fetch(cssPath, { signal: fetchSignal })
        .then((res) => {
            if (res.ok && !fetchSignal?.aborted) {
                document.head.appendChild(link);
            }
        })
        .catch(() => {
            // Ignora cancelamento de troca rapida de aba ou ausencia de CSS especifico
        });
};

export function initJournal({ signal } = {}) {
    const nav = document.getElementById('bujo-nav');
    const content = document.getElementById('bujo-content');
    if (!nav) return () => {};

    const journalScope = createEventScope(signal);
    const tabs = Array.from(nav.querySelectorAll('.bujo-nav-link'));

    const updateTabScrollControls = () => {
        const maxScroll = Math.max(0, (nav.scrollWidth || 0) - (nav.clientWidth || 0));
        const hasOverflow = maxScroll > 4;
        if (!hasOverflow) {
            nav.classList?.remove('is-fade-left', 'is-fade-right');
            return;
        }
        const left = nav.scrollLeft || 0;
        nav.classList?.toggle('is-fade-left', left > 2);
        nav.classList?.toggle('is-fade-right', left < maxScroll - 2);
    };

    journalScope.on(nav, 'scroll', updateTabScrollControls, { passive: true });
    if (typeof window !== 'undefined') {
        journalScope.on(window, 'resize', updateTabScrollControls);
    }

    let activeViewScope = null;
    let activeViewBoundary = null;
    let activeFetchController = null;
    const restoredTab = readStoredJournalTab();
    let currentView = restoredTab || 'dashboard';

    function disposeActiveView() {
        setPagePrimaryAction(null);
        if (activeViewBoundary) {
            activeViewBoundary.dispose();
            activeViewBoundary = null;
        }
        if (activeViewScope) {
            activeViewScope.dispose();
            activeViewScope = null;
        }
    }

    journalScope.onDispose(() => {
        if (activeFetchController) {
            activeFetchController.abort();
            activeFetchController = null;
        }
        disposeActiveView();
    });

    const renderView = async (view) => {
        if (!content) {
            logger.error('Container de conteúdo do Bullet Journal (#bujo-content) não encontrado.');
            return;
        }

        if (!isValidBujoView(view)) {
            logger.warn('Tentativa de carregar visão inválida do Bullet Journal.', { view });
            renderBujoStatusCard(content, 'Seção não encontrada.');
            return;
        }

        currentView = view;

        if (activeFetchController) {
            activeFetchController.abort();
        }
        const fetchController = new AbortController();
        activeFetchController = fetchController;

        disposeActiveView();
        const viewScope = journalScope.createChildScope();
        activeViewScope = viewScope;

        const viewBoundary = createErrorBoundary({
            container: content,
            signal: viewScope.signal,
            title: 'Erro ao carregar seção do diário',
            defaultCode: ERROR_CODES.MODULE_LOAD_ERROR,
            homeHref: null,
            onRetry: () => renderView(currentView),
            onReset: () => {
                appState.resetSlice('bujo');
                renderView(currentView);
            }
        });
        activeViewBoundary = viewBoundary;

        const outcome = await viewBoundary.runAsync(
            async () => {
                let response;
                try {
                    response = await fetch(`./src/pages/bujo/${view}.html`, { signal: fetchController.signal });
                } catch (error) {
                    if (error?.name === 'AbortError' || fetchController.signal.aborted) {
                        throw error;
                    }
                    throw new AppError(
                        ERROR_CODES.NETWORK_ERROR,
                        'Não foi possível carregar esta seção do Bullet Journal.',
                        { cause: error, context: { view } }
                    );
                }

                if (fetchController.signal.aborted || viewScope.isAborted()) {
                    return;
                }
                if (!response.ok) {
                    throw new AppError(
                        response.status === 404 ? ERROR_CODES.NOT_FOUND_ERROR : ERROR_CODES.MODULE_LOAD_ERROR,
                        'Seção não encontrada.',
                        { context: { view, status: response.status } }
                    );
                }

                const html = await response.text();
                if (fetchController.signal.aborted || viewScope.isAborted()) {
                    return;
                }

                renderSafeHtml(content, html);
                hydrateIcons(content, content.ownerDocument || document);
                hydrateArt(content, content.ownerDocument || document);
                loadViewCss(view, fetchController.signal);

                const module = await import(`../bujo/${view}.js`);
                if (fetchController.signal.aborted || viewScope.isAborted()) {
                    return;
                }

                if (module.default && typeof module.default === 'function') {
                    const cleanup = await module.default({
                        signal: viewScope.signal,
                        errorBoundary: viewBoundary
                    });
                    if (typeof cleanup === 'function') {
                        viewScope.onDispose(cleanup);
                    }
                }
            },
            {
                childScope: viewScope,
                signal: fetchController.signal,
                context: { view }
            }
        );

        if (!outcome.ok && !outcome.aborted) {
            logger.error('Erro ao renderizar módulo do Bullet Journal.', {
                view,
                code: outcome.error?.code
            });
        }

        if (activeFetchController === fetchController) {
            activeFetchController = null;
        }
    };

    const prefersReducedMotion = () =>
        typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const tabController = createTabController({
        container: nav,
        tabs,
        tabSelector: '.bujo-nav-link',
        signal: journalScope.signal,
        onActivate: (targetTab) => {
            if (content && targetTab.id) {
                content.setAttribute('aria-labelledby', targetTab.id);
            }
            targetTab.scrollIntoView?.({
                inline: 'center',
                block: 'nearest',
                behavior: prefersReducedMotion() ? 'auto' : 'smooth'
            });
            updateTabScrollControls();
            if (typeof globalThis.requestAnimationFrame === 'function') {
                globalThis.requestAnimationFrame(() => {
                    if (!journalScope.isAborted()) updateTabScrollControls();
                });
            }
            const view = targetTab.dataset.view;
            if (view) {
                if (isValidBujoView(view)) {
                    writeStoredJournalTab(view);
                }
                renderView(view);
            }
        }
    });

    const initialTab = tabs.find((tab) => tab.dataset?.view === currentView) || tabs[0];
    if (initialTab && initialTab.dataset?.view && initialTab.dataset.view !== 'dashboard') {
        tabController.activate(initialTab, false);
    } else {
        updateTabScrollControls();
        if (typeof globalThis.requestAnimationFrame === 'function') {
            globalThis.requestAnimationFrame(() => {
                if (!journalScope.isAborted()) updateTabScrollControls();
            });
        }
        renderView(currentView);
    }

    if (typeof document !== 'undefined' && document.fonts?.ready?.then) {
        document.fonts.ready.then(() => {
            if (!journalScope.isAborted()) updateTabScrollControls();
        }).catch(() => {});
    }

    return journalScope.dispose;
}
