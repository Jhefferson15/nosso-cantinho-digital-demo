import { getNextTabIndex } from '../core/a11y-logic.js';
import { createEventScope } from '../core/lifecycle.js';

/**
 * Controlador reutilizavel de abas WAI-ARIA (tablist/tab/tabpanel) com clique
 * e navegacao circular por teclado (setas, Home, End, Enter e Espaco).
 *
 * @param {{
 *   container: Element|null,
 *   tabs: Element[],
 *   panels?: Element[],
 *   getPanelForTab?: (tab: Element) => Element|null|undefined,
 *   onActivate?: (tab: Element) => void,
 *   tabSelector?: string,
 *   orientation?: 'horizontal'|'vertical'|'both',
 *   signal?: AbortSignal
 * }} options
 */
export function createTabController({
    container,
    tabs = [],
    panels = [],
    getPanelForTab,
    onActivate,
    tabSelector = '[role="tab"]',
    orientation = 'horizontal',
    signal
} = {}) {
    const scope = createEventScope(signal);
    const tabList = Array.isArray(tabs) ? tabs : [];
    const panelList = Array.isArray(panels) ? panels : [];

    if (container && typeof container.getAttribute === 'function' && !container.getAttribute('role')) {
        container.setAttribute('role', 'tablist');
    }

    function activate(targetTab, moveFocus = false) {
        if (!targetTab) return;

        const targetPanel = typeof getPanelForTab === 'function' ? getPanelForTab(targetTab) : null;

        tabList.forEach((tab) => {
            const isActive = tab === targetTab;
            tab.classList.toggle('active', isActive);
            tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
            tab.setAttribute('tabindex', isActive ? '0' : '-1');
        });

        panelList.forEach((panel) => {
            const isTarget = panel === targetPanel;
            panel.classList.toggle('active', isTarget);
            panel.hidden = !isTarget;
        });

        if (typeof targetTab.scrollIntoView === 'function') {
            const reduced = typeof window !== 'undefined'
                && typeof window.matchMedia === 'function'
                && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            targetTab.scrollIntoView({
                inline: 'center',
                block: 'nearest',
                behavior: reduced ? 'auto' : 'smooth'
            });
        }

        if (moveFocus && typeof targetTab.focus === 'function') {
            targetTab.focus();
        }

        if (typeof onActivate === 'function') {
            onActivate(targetTab);
        }
    }

    if (container && tabList.length > 0) {
        scope.on(container, 'click', (e) => {
            const clickedTab = e.target?.closest?.(tabSelector);
            if (!clickedTab || !tabList.includes(clickedTab)) return;
            if (clickedTab.tagName === 'A') {
                e.preventDefault();
            }
            activate(clickedTab, false);
        });

        scope.on(container, 'keydown', (e) => {
            const currentTab = e.target?.closest?.(tabSelector);
            if (!currentTab || !tabList.includes(currentTab)) return;

            const currentIndex = tabList.indexOf(currentTab);
            if (currentIndex === -1) return;

            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                activate(currentTab, false);
                return;
            }

            const nextIndex = getNextTabIndex(currentIndex, e.key, tabList.length, { orientation });
            if (nextIndex !== null) {
                e.preventDefault();
                activate(tabList[nextIndex], true);
            }
        });
    }

    return {
        activate,
        dispose: scope.dispose,
        getTabs: () => tabList
    };
}

export function initTabs({ signal } = {}) {
    const scope = createEventScope(signal);
    const tabContainers = document.querySelectorAll('.tabs-container');

    tabContainers.forEach((container) => {
        const tabNav = container.querySelector('.tab-nav');
        const tabButtons = Array.from(container.querySelectorAll('.tab-button'));
        const tabContents = Array.from(container.querySelectorAll('.tab-content'));

        if (tabButtons.length === 0) return;

        if (tabNav) {
            tabNav.setAttribute('role', 'tablist');
        }

        tabButtons.forEach((button, index) => {
            if (!button.id) {
                button.id = `tab-btn-${index}-${button.dataset.tabTarget || 'panel'}`;
            }
            button.setAttribute('role', 'tab');
            if (button.dataset.tabTarget) {
                button.setAttribute('aria-controls', button.dataset.tabTarget);
                const panel = tabContents.find((content) => content.id === button.dataset.tabTarget)
                    || document.getElementById(button.dataset.tabTarget);
                if (panel) {
                    panel.setAttribute('role', 'tabpanel');
                    panel.setAttribute('aria-labelledby', button.id);
                }
            }
        });

        const controller = createTabController({
            container,
            tabs: tabButtons,
            panels: tabContents,
            tabSelector: '.tab-button',
            signal: scope.signal,
            getPanelForTab: (tab) => tabContents.find((panel) => panel.id === tab.dataset.tabTarget) || null
        });

        const initialActive = tabButtons.find((btn) => btn.classList.contains('active')) || tabButtons[0];
        controller.activate(initialActive, false);
    });

    return scope.dispose;
}
