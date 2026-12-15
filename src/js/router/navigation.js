import { createSvgIcon } from '../components/icons.js';
import { createModalController } from '../components/modal-a11y.js';
import { clearElement } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { normalizeHashPath } from './route-utils.js';

export function onNavigate(pathname) {
    window.location.hash = normalizeHashPath(pathname);
}

/**
 * Move o foco programaticamente para o container principal ao acionar o skip link.
 *
 * @param {string} [href]
 * @param {Document} [doc]
 * @returns {boolean}
 */
export function focusSkipTarget(href = '#app', doc = globalThis.document) {
    if (!doc || typeof doc.getElementById !== 'function') {
        return false;
    }

    const rawId = typeof href === 'string' && href.startsWith('#') ? href.slice(1) : 'app';
    const targetId = rawId && !rawId.startsWith('/') ? rawId : 'app';
    const target = doc.getElementById(targetId) || doc.getElementById('app');
    if (!target) {
        return false;
    }

    if (typeof target.hasAttribute === 'function' && !target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1');
    }
    if (typeof target.focus === 'function') {
        target.focus();
    }
    return true;
}

/**
 * Intercepta o clique do skip link para evitar colisao de href="#app" com o roteador de hash.
 *
 * @param {Event} event
 * @param {Document} [doc]
 * @returns {boolean}
 */
export function handleSkipLinkClick(event, doc = globalThis.document) {
    if (event && typeof event.preventDefault === 'function') {
        event.preventDefault();
    }
    const anchor = event?.currentTarget || event?.target?.closest?.('.skip-link');
    const href = anchor && typeof anchor.getAttribute === 'function' ? anchor.getAttribute('href') : '#app';
    return focusSkipTarget(href || '#app', doc);
}

/**
 * Registra o manipulador do skip link para o conteudo principal.
 *
 * @param {Document} [doc]
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {() => void}
 */
export function bindSkipLink(doc = globalThis.document, { signal } = {}) {
    if (!doc || typeof doc.querySelector !== 'function') {
        return () => {};
    }
    const skipLink = doc.querySelector('.skip-link');
    if (!skipLink || typeof skipLink.addEventListener !== 'function') {
        return () => {};
    }

    const listener = (event) => {
        handleSkipLinkClick(event, doc);
    };
    skipLink.addEventListener('click', listener, signal ? { signal } : undefined);
    return () => skipLink.removeEventListener('click', listener);
}

let activeShellCloser = null;
let fabHandlerScope = null;
let pageToolbarHandlerScope = null;

/**
 * Atualiza titulo, icone de secao, marca e acoes da barra superior mobile (G2/D5).
 *
 * @param {{ title?: string, showBrandMark?: boolean, iconName?: string, actions?: Element[] }} [options]
 * @param {Document} [doc]
 */
export function setTopbar({ title, showBrandMark, iconName, actions } = {}, doc = globalThis.document) {
    if (!doc || typeof doc.getElementById !== 'function') return;

    const titleEl = doc.getElementById('topbar-title');
    if (titleEl && title !== undefined) {
        titleEl.textContent = String(title);
    }

    const brandMark = doc.getElementById('topbar-brand-mark');
    if (brandMark && showBrandMark !== undefined) {
        brandMark.hidden = !showBrandMark;
    }

    const sectionIconHost = doc.getElementById('topbar-section-icon');
    if (sectionIconHost && iconName !== undefined) {
        clearElement(sectionIconHost);
        if (iconName) {
            sectionIconHost.appendChild(
                createSvgIcon(iconName, { className: 'icon--24 app-icon--duo', doc })
            );
        }
    }

    const actionsHost = doc.getElementById('topbar-actions');
    if (actionsHost && actions !== undefined) {
        clearElement(actionsHost);
        if (Array.isArray(actions)) {
            for (const node of actions) {
                if (node) {
                    actionsHost.appendChild(node);
                }
            }
        }
    }
}

/**
 * Configura ou oculta o FAB unico do shell no mobile (G3).
 *
 * @param {{ label: string, onClick: (event: Event) => void }|null} config
 * @param {Document} [doc]
 */
export function setFab(config, doc = globalThis.document) {
    if (fabHandlerScope) {
        fabHandlerScope.dispose();
        fabHandlerScope = null;
    }

    if (!doc || typeof doc.getElementById !== 'function') return;
    const fab = doc.getElementById('app-fab');
    const body = doc.body;

    if (!config || typeof config.onClick !== 'function') {
        if (fab) {
            fab.hidden = true;
        }
        body?.classList?.remove('has-fab');
        return;
    }

    if (fab) {
        const label = String(config.label || 'Adicionar');
        fab.hidden = false;
        fab.setAttribute('aria-label', label);
        fab.setAttribute('title', label);
        fabHandlerScope = createEventScope();
        fabHandlerScope.on(fab, 'click', (event) => config.onClick(event, fab));
    }
    body?.classList?.add('has-fab');
}

/**
 * Sincroniza a acao primaria da barra de pagina (desktop) e do FAB (mobile).
 *
 * @param {{ label: string, onClick: (event: Event, triggerEl: Element) => void }|null} config
 * @param {Document} [doc]
 */
export function setPagePrimaryAction(config, doc = globalThis.document) {
    if (pageToolbarHandlerScope) {
        pageToolbarHandlerScope.dispose();
        pageToolbarHandlerScope = null;
    }

    if (doc && typeof doc.getElementById === 'function') {
        const toolbarBtn = doc.getElementById('journal-primary-action');
        if (toolbarBtn) {
            if (!config || typeof config.onClick !== 'function') {
                toolbarBtn.hidden = true;
            } else {
                const labelText = String(config.label || 'Adicionar');
                const labelSpan = toolbarBtn.querySelector('.page-primary-action-label');
                if (labelSpan) {
                    labelSpan.textContent = labelText;
                } else {
                    toolbarBtn.textContent = labelText;
                }
                toolbarBtn.hidden = false;
                pageToolbarHandlerScope = createEventScope();
                pageToolbarHandlerScope.on(toolbarBtn, 'click', (event) => config.onClick(event, toolbarBtn));
            }
        }
    }

    setFab(config, doc);
}

/**
 * Fecha quaisquer paineis de navegacao mobile/tablet/desktop abertos (ex.: ao mudar de rota).
 */
export function closeShellOverlays({ restoreFocus = false } = {}) {
    if (typeof activeShellCloser === 'function') {
        activeShellCloser({ restoreFocus });
    }
}

/**
 * Coordena navegacao responsiva (sidebar desktop, trilho tablet, barra inferior + sheet "Mais" mobile)
 * e o painel/popover/sheet de demonstracao e sincronizacao sem duplicar IDs no DOM.
 *
 * @param {{ onResetDemo?: () => void, signal?: AbortSignal }} [options]
 * @returns {() => void}
 */
export function initShellNavigation({ onResetDemo, signal } = {}) {
    const doc = globalThis.document;
    const win = globalThis.window;
    if (!doc || !win) return () => {};

    const scope = createEventScope(signal);
    const appNav = doc.querySelector('.app-nav');
    const primaryList = doc.getElementById('nav-primary-list');
    const navFooter = appNav?.querySelector('.nav-footer') || null;
    const integrationsLink = doc.getElementById('nav-integrations-link');
    const moreBtn = doc.getElementById('nav-more-btn');
    const moreSheet = doc.getElementById('nav-more-sheet');
    const moreCloseBtn = doc.getElementById('nav-more-close');
    const moreLinksHost = doc.getElementById('nav-more-links');
    const moreStatusBtn = doc.getElementById('more-status-btn');

    const desktopStatusBtn = doc.getElementById('shell-status-btn');
    const tabletDemoBtn = doc.getElementById('demo-popover-btn');
    const demoOverlay = doc.getElementById('demo-panel-overlay');
    const demoPanel = doc.getElementById('demo-panel');
    const demoCloseBtn = doc.getElementById('demo-panel-close');
    const demoResetBtn = doc.getElementById('reset-demo-btn');

    const secondaryLinks = appNav
        ? Array.from(appNav.querySelectorAll('.nav-link--secondary'))
        : [];
    secondaryLinks.sort((a, b) => Number(a.dataset.navOrder || 99) - Number(b.dataset.navOrder || 99));

    const moreController = moreSheet
        ? createModalController({
            modalElement: moreSheet,
            closeButton: moreCloseBtn,
            closeOnBackdrop: true,
            hiddenClass: 'hidden',
            signal: scope.signal,
            onClose: () => {
                moreBtn?.setAttribute('aria-expanded', 'false');
            }
        })
        : null;

    const demoController = demoOverlay
        ? createModalController({
            modalElement: demoOverlay,
            closeButton: demoCloseBtn,
            closeOnBackdrop: true,
            openClass: 'is-open',
            signal: scope.signal,
            onClose: () => {
                desktopStatusBtn?.setAttribute('aria-expanded', 'false');
                tabletDemoBtn?.setAttribute('aria-expanded', 'false');
                moreStatusBtn?.setAttribute('aria-expanded', 'false');
            }
        })
        : null;

    function restoreSecondaryLinksToPrimary() {
        if (primaryList) {
            const primaryItems = Array.from(primaryList.children).filter((el) => el !== moreBtn);
            const listSecondary = secondaryLinks.filter((el) => el !== integrationsLink);
            const merged = [...primaryItems, ...listSecondary].filter(
                (el, index, arr) => arr.indexOf(el) === index
            );
            merged.sort((a, b) => Number(a.dataset.navOrder || 99) - Number(b.dataset.navOrder || 99));
            for (const item of merged) {
                primaryList.insertBefore(item, moreBtn || null);
            }
        }
        if (navFooter && integrationsLink && integrationsLink.parentNode !== navFooter) {
            navFooter.insertBefore(integrationsLink, navFooter.firstChild || null);
        }
    }

    function moveSecondaryLinksToMoreSheet() {
        if (!moreLinksHost || secondaryLinks.length === 0) return;
        for (const link of secondaryLinks) {
            moreLinksHost.appendChild(link);
        }
    }

    const mobileMq = typeof win.matchMedia === 'function' ? win.matchMedia('(max-width: 599px)') : null;

    function syncResponsiveLayout() {
        const isMobile = mobileMq ? mobileMq.matches : win.innerWidth <= 599;

        if (isMobile) {
            moveSecondaryLinksToMoreSheet();
        } else {
            if (moreController?.isOpen()) {
                moreController.close({ restoreFocus: false });
            }
            restoreSecondaryLinksToPrimary();
        }

        if (demoOverlay && demoOverlay.parentNode !== doc.body) {
            doc.body.appendChild(demoOverlay);
        }
        if (demoOverlay && !demoController?.isOpen()) {
            demoOverlay.setAttribute('aria-hidden', 'true');
        }
    }

    if (moreBtn && moreController) {
        scope.on(moreBtn, 'click', () => {
            if (moreController.isOpen()) {
                moreController.close({ restoreFocus: true });
                return;
            }
            if (demoController?.isOpen()) {
                demoController.close({ restoreFocus: false });
            }
            moreBtn.setAttribute('aria-expanded', 'true');
            moreController.open({
                returnFocusTo: moreBtn,
                initialFocus: moreLinksHost?.querySelector('.nav-link') || moreCloseBtn
            });
        });
    }

    function openStatusPanel(triggerBtn, returnFocusTarget = triggerBtn) {
        if (!demoController || !demoOverlay) return;
        if (demoController.isOpen()) {
            demoController.close({ restoreFocus: true });
            return;
        }
        if (moreController?.isOpen()) {
            moreController.close({ restoreFocus: false });
        }
        triggerBtn?.setAttribute('aria-expanded', 'true');
        if (demoPanel) {
            demoPanel.setAttribute('role', 'dialog');
            demoPanel.setAttribute('aria-modal', 'true');
            demoPanel.setAttribute('aria-labelledby', 'demo-panel-title');
        }
        demoController.open({
            returnFocusTo: returnFocusTarget,
            initialFocus: demoCloseBtn || demoResetBtn
        });
    }

    if (desktopStatusBtn) {
        scope.on(desktopStatusBtn, 'click', () => openStatusPanel(desktopStatusBtn, desktopStatusBtn));
    }

    if (tabletDemoBtn) {
        scope.on(tabletDemoBtn, 'click', () => openStatusPanel(tabletDemoBtn, tabletDemoBtn));
    }

    if (moreStatusBtn) {
        scope.on(moreStatusBtn, 'click', () => openStatusPanel(moreStatusBtn, moreBtn || moreStatusBtn));
    }

    if (demoResetBtn && typeof onResetDemo === 'function') {
        scope.on(demoResetBtn, 'click', () => {
            if (demoController?.isOpen()) {
                demoController.close({ restoreFocus: false });
            }
            onResetDemo();
        });
    }

    activeShellCloser = ({ restoreFocus = false } = {}) => {
        if (moreController?.isOpen()) {
            moreController.close({ restoreFocus });
        }
        if (demoController?.isOpen()) {
            demoController.close({ restoreFocus });
        }
    };

    if (mobileMq && typeof mobileMq.addEventListener === 'function') {
        scope.on(mobileMq, 'change', syncResponsiveLayout);
    }

    syncResponsiveLayout();

    scope.onDispose(() => {
        if (activeShellCloser) {
            activeShellCloser = null;
        }
        if (fabHandlerScope) {
            fabHandlerScope.dispose();
            fabHandlerScope = null;
        }
        if (pageToolbarHandlerScope) {
            pageToolbarHandlerScope.dispose();
            pageToolbarHandlerScope = null;
        }
        restoreSecondaryLinksToPrimary();
    });

    return scope.dispose;
}
