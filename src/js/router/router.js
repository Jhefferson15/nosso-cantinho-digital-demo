import { hydrateArt } from '../components/art.js';
import { createErrorBoundary } from '../components/error-boundary.js';
import { hydrateIcons } from '../components/icons.js';
import { renderSafeHtml } from '../core/dom-helpers.js';
import { AppError, ERROR_CODES } from '../core/errors.js';
import { createEventScope } from '../core/lifecycle.js';
import { createLogger } from '../core/logger.js';
import { appState } from '../services/app-store.js';
import { closeShellOverlays, onNavigate, setFab, setPagePrimaryAction, setTopbar } from './navigation.js';
import { resolveRoute } from './route-utils.js';
import { routes } from './routes.js';

const logger = createLogger('router');

let hasLoadedInitialPage = false;
let activeRouteScope = null;
let activeRouteBoundary = null;
let activeFetchController = null;

function resolveBodyRouteKey(path, isNotFound) {
    if (isNotFound) return '404';
    if (path === '#/' || !path) return 'home';
    if (path === '#/integracoes') return 'integrations';
    return path.replace(/^#\//, '') || 'home';
}

function normalizeNavMatchPath(path) {
    if (path === '#/integracoes') return '#/integrations';
    return path;
}

function updateActiveNavLinks(activePath) {
    const matchPath = normalizeNavMatchPath(activePath);
    const moreSheet = document.getElementById('nav-more-sheet');
    const moreBtn = document.getElementById('nav-more-btn');
    let activeInsideMore = false;

    document.querySelectorAll('.nav-link[data-link], .app-nav .nav-link').forEach((link) => {
        const href = link.getAttribute('href') || '';
        const isActive = href === matchPath;
        link.classList.toggle('active', isActive);
        if (isActive) {
            link.setAttribute('aria-current', 'page');
            if (moreSheet && typeof moreSheet.contains === 'function' && moreSheet.contains(link)) {
                activeInsideMore = true;
            }
        } else {
            link.removeAttribute('aria-current');
        }
    });

    if (moreBtn) {
        moreBtn.classList.toggle('active', activeInsideMore);
    }
}

function disposeActiveRoute() {
    if (activeRouteBoundary) {
        activeRouteBoundary.dispose();
        activeRouteBoundary = null;
    }
    if (activeRouteScope) {
        activeRouteScope.dispose();
        activeRouteScope = null;
    }
}

const loadPage = async () => {
    const contentDiv = document.getElementById('app');
    if (!contentDiv) {
        logger.error("Container principal '#app' não encontrado.");
        return;
    }

    const { path, route, isNotFound } = resolveRoute(window.location.hash, routes);
    if (!route) return;

    if (activeFetchController) {
        activeFetchController.abort();
    }
    const fetchController = new AbortController();
    activeFetchController = fetchController;

    closeShellOverlays({ restoreFocus: false });
    disposeActiveRoute();

    if (document.body?.dataset) {
        document.body.dataset.route = resolveBodyRouteKey(path, isNotFound);
    }

    updateActiveNavLinks(path);
    document.title = `${route.title} | Nosso Cantinho Digital`;

    const routeScope = createEventScope();
    activeRouteScope = routeScope;
    const initScope = routeScope.createChildScope();

    const routeBoundary = createErrorBoundary({
        container: contentDiv,
        signal: routeScope.signal,
        title: 'Erro ao carregar página',
        defaultCode: ERROR_CODES.MODULE_LOAD_ERROR,
        homeHref: '#/',
        onRetry: () => loadPage(),
        onReset: () => {
            appState.resetAll();
            loadPage();
        }
    });
    activeRouteBoundary = routeBoundary;

    const outcome = await routeBoundary.runAsync(
        async () => {
            let response;
            try {
                response = await fetch(route.template, { signal: fetchController.signal });
            } catch (error) {
                if (error?.name === 'AbortError' || fetchController.signal.aborted) {
                    throw error;
                }
                throw new AppError(
                    ERROR_CODES.NETWORK_ERROR,
                    'Não foi possível carregar o conteúdo desta página. Verifique sua conexão.',
                    { cause: error, context: { path, template: route.template } }
                );
            }

            if (response.headers?.get?.('X-Offline-Fallback') === '1') {
                throw new AppError(
                    ERROR_CODES.NETWORK_ERROR,
                    'Você está offline e este módulo ainda não foi salvo no cache local. Reconecte-se à internet para carregá-lo pela primeira vez.',
                    { context: { path, template: route.template, offlineFallback: true } }
                );
            }

            if (!response.ok) {
                throw new AppError(
                    response.status === 404 ? ERROR_CODES.NOT_FOUND_ERROR : ERROR_CODES.MODULE_LOAD_ERROR,
                    'Não foi possível exibir este módulo no momento.',
                    { context: { path, template: route.template, status: response.status } }
                );
            }

            const html = await response.text();
            if (fetchController.signal.aborted || routeScope.isAborted()) {
                return;
            }

            renderSafeHtml(contentDiv, html);
            hydrateIcons(contentDiv, contentDiv.ownerDocument || document);
            hydrateArt(contentDiv, contentDiv.ownerDocument || document);

            setPagePrimaryAction(null, contentDiv.ownerDocument || document);
            setFab(null, contentDiv.ownerDocument || document);
            const topbarTitle = path === '#/' ? 'Cantinho' : (route.shortTitle || route.title);
            setTopbar(
                {
                    title: topbarTitle,
                    showBrandMark: false,
                    iconName: route.icon || 'home',
                    actions: []
                },
                contentDiv.ownerDocument || document
            );

            if (contentDiv.classList) {
                contentDiv.classList.remove('route-enter');
                void contentDiv.offsetWidth;
                contentDiv.classList.add('route-enter');
            }

            if (typeof route.init === 'function') {
                const cleanup = await route.init({
                    signal: initScope.signal,
                    errorBoundary: routeBoundary
                });
                if (typeof cleanup === 'function') {
                    initScope.onDispose(cleanup);
                }
            }

            if (hasLoadedInitialPage) {
                contentDiv.focus({ preventScroll: true });
            }
            hasLoadedInitialPage = true;
        },
        {
            childScope: initScope,
            signal: fetchController.signal,
            context: { path, template: route.template }
        }
    );

    if (!outcome.ok && !outcome.aborted) {
        logger.error('Rota protegida pela fronteira de erro.', {
            path,
            code: outcome.error?.code
        });
    }

    if (activeFetchController === fetchController) {
        activeFetchController = null;
    }
};

window.addEventListener('hashchange', loadPage);

export { loadPage, onNavigate, setTopbar };
