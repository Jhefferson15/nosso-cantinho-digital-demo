import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { appState } from '../src/js/services/app-store.js';
import { bujoService } from '../src/js/services/bujo-service.js';
import { plansService } from '../src/js/services/plans-service.js';
import { momentsService } from '../src/js/moments/moments-service.js';

function matchesSimpleSelector(el, selector) {
    if (!el || el.nodeType !== 1 || !selector) return false;
    const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1) {
        return parts.some((part) => matchesSimpleSelector(el, part));
    }

    const tokens = selector.trim().split(/\s+/);
    if (tokens.length > 1) {
        const last = tokens[tokens.length - 1];
        if (!matchesCompound(el, last)) return false;
        let current = el.parentNode;
        let tokenIdx = tokens.length - 2;
        while (current && tokenIdx >= 0) {
            if (matchesCompound(current, tokens[tokenIdx])) {
                tokenIdx -= 1;
            }
            current = current.parentNode;
        }
        return tokenIdx < 0;
    }

    return matchesCompound(el, tokens[0]);
}

function matchesCompound(el, token) {
    if (!el || el.nodeType !== 1 || !token) return false;
    let remaining = token;

    const notMatches = [...remaining.matchAll(/:not\(([^)]+)\)/g)];
    for (const m of notMatches) {
        if (matchesCompound(el, m[1])) return false;
        remaining = remaining.replace(m[0], '');
    }

    const tagMatch = remaining.match(/^([a-zA-Z][a-zA-Z0-9-]*)/);
    if (tagMatch) {
        if (el.tagName.toLowerCase() !== tagMatch[1].toLowerCase()) return false;
        remaining = remaining.slice(tagMatch[0].length);
    }

    for (const idMatch of remaining.matchAll(/#([a-zA-Z0-9_-]+)/g)) {
        if (el.id !== idMatch[1]) return false;
    }
    remaining = remaining.replace(/#[a-zA-Z0-9_-]+/g, '');

    for (const clsMatch of remaining.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
        if (!el.classList.contains(clsMatch[1])) return false;
    }
    remaining = remaining.replace(/\.[a-zA-Z0-9_-]+/g, '');

    for (const attrMatch of remaining.matchAll(/\[([a-zA-Z0-9_-]+)(?:=["']?([^"'\]]*)["']?)?\]/g)) {
        const attrName = attrMatch[1].toLowerCase();
        const attrVal = attrMatch[2];
        const has = attrName === 'disabled'
            ? Boolean(el.disabled || el.hasAttribute('disabled'))
            : attrName === 'hidden'
                ? Boolean(el.hidden || el.hasAttribute('hidden'))
                : el.hasAttribute(attrName);
        if (!has) return false;
        if (attrVal !== undefined) {
            const actual = attrName === 'type' ? (el.getAttribute('type') ?? el.type ?? '') : el.getAttribute(attrName);
            if (actual !== attrVal) return false;
        }
    }

    return true;
}

function createDomEnvironment() {
    class MockNode extends EventTarget {
        constructor(nodeType) {
            super();
            this.nodeType = nodeType;
            this.childNodes = [];
            this.parentNode = null;
        }
        get firstChild() {
            return this.childNodes[0] || null;
        }
        get isConnected() {
            let cur = this;
            while (cur) {
                if (cur === doc.documentElement || cur === doc.body || cur === doc.head) return true;
                cur = cur.parentNode;
            }
            return false;
        }
        appendChild(child) {
            if (child.nodeType === 11) {
                const moved = [...child.childNodes];
                child.childNodes = [];
                for (const node of moved) {
                    node.parentNode = this;
                    this.childNodes.push(node);
                }
                return child;
            }
            if (child.parentNode) {
                child.parentNode.removeChild(child);
            }
            child.parentNode = this;
            this.childNodes.push(child);
            return child;
        }
        insertBefore(newNode, refNode) {
            if (!refNode) return this.appendChild(newNode);
            if (newNode.parentNode) {
                newNode.parentNode.removeChild(newNode);
            }
            const idx = this.childNodes.indexOf(refNode);
            if (idx === -1) return this.appendChild(newNode);
            newNode.parentNode = this;
            this.childNodes.splice(idx, 0, newNode);
            return newNode;
        }
        removeChild(child) {
            const idx = this.childNodes.indexOf(child);
            if (idx !== -1) {
                this.childNodes.splice(idx, 1);
                child.parentNode = null;
            }
            return child;
        }
        replaceChildren(...nodes) {
            for (const existing of [...this.childNodes]) {
                existing.parentNode = null;
            }
            this.childNodes = [];
            for (const node of nodes) {
                this.appendChild(node);
            }
        }
        contains(other) {
            let cur = other;
            while (cur) {
                if (cur === this) return true;
                cur = cur.parentNode;
            }
            return false;
        }
    }

    class MockElement extends MockNode {
        constructor(tagName) {
            super(1);
            this.tagName = tagName.toUpperCase();
            this.attributesMap = new Map();
            this.dataset = {};
            this.style = {};
            this.hidden = false;
            this.disabled = false;
            this.checked = false;
            this.value = '';
            this.clientWidth = 200;
            this.ownerDocument = doc;
            this._textContent = '';
            this.classList = {
                add: (...cls) => {
                    const set = new Set(this.className.split(/\s+/).filter(Boolean));
                    cls.forEach((c) => set.add(c));
                    this.className = [...set].join(' ');
                },
                remove: (...cls) => {
                    const set = new Set(this.className.split(/\s+/).filter(Boolean));
                    cls.forEach((c) => set.delete(c));
                    this.className = [...set].join(' ');
                },
                toggle: (c, force) => {
                    const set = new Set(this.className.split(/\s+/).filter(Boolean));
                    const next = force !== undefined ? Boolean(force) : !set.has(c);
                    if (next) set.add(c);
                    else set.delete(c);
                    this.className = [...set].join(' ');
                    return next;
                },
                contains: (c) => this.className.split(/\s+/).filter(Boolean).includes(c)
            };
        }
        get children() {
            return this.childNodes.filter((n) => n.nodeType === 1);
        }
        get firstElementChild() {
            return this.children[0] || null;
        }
        get id() {
            return this.attributesMap.get('id') || '';
        }
        set id(val) {
            this.setAttribute('id', val);
        }
        get className() {
            return this.attributesMap.get('class') || '';
        }
        set className(val) {
            this.attributesMap.set('class', String(val));
        }
        get textContent() {
            if (this.childNodes.length === 0) return this._textContent;
            return this.childNodes.map((c) => c.textContent || '').join('');
        }
        set textContent(val) {
            this._textContent = String(val);
            for (const c of this.childNodes) c.parentNode = null;
            this.childNodes = [];
        }
        get src() {
            return this.getAttribute('src') || '';
        }
        set src(val) {
            this.setAttribute('src', val);
        }
        get href() {
            return this.getAttribute('href') || '';
        }
        set href(val) {
            this.setAttribute('href', val);
        }
        get type() {
            return this.getAttribute('type') || '';
        }
        set type(val) {
            this.setAttribute('type', val);
        }
        get alt() {
            return this.getAttribute('alt') || '';
        }
        set alt(val) {
            this.setAttribute('alt', val);
        }
        setAttribute(name, val) {
            const lower = String(name).toLowerCase();
            this.attributesMap.set(lower, String(val));
            if (lower === 'value') this.value = String(val);
            if (lower === 'hidden') this.hidden = true;
            if (lower === 'disabled') this.disabled = true;
        }
        getAttribute(name) {
            const lower = String(name).toLowerCase();
            return this.attributesMap.has(lower) ? this.attributesMap.get(lower) : null;
        }
        hasAttribute(name) {
            return this.attributesMap.has(String(name).toLowerCase());
        }
        removeAttribute(name) {
            const lower = String(name).toLowerCase();
            this.attributesMap.delete(lower);
            if (lower === 'hidden') this.hidden = false;
            if (lower === 'disabled') this.disabled = false;
        }
        remove() {
            if (this.parentNode) {
                this.parentNode.removeChild(this);
            }
        }
        focus() {
            doc.activeElement = this;
            this.focusCount = (this.focusCount || 0) + 1;
        }
        click() {
            this.clickedCount = (this.clickedCount || 0) + 1;
            const ev = new Event('click', { bubbles: true, cancelable: true });
            Object.defineProperty(ev, 'target', { value: this });
            this.dispatchEvent(ev);
        }
        dispatchEvent(event) {
            if (!event.target) {
                try {
                    Object.defineProperty(event, 'target', { value: this });
                } catch {
                    // ignore if non-configurable
                }
            }
            let current = this;
            while (current) {
                super.dispatchEvent.call(current, event);
                if (event.cancelBubble || !event.bubbles) break;
                current = current.parentNode;
            }
            return !event.defaultPrevented;
        }
        querySelectorAll(selector) {
            const results = [];
            const walk = (node) => {
                for (const child of node.children || []) {
                    if (matchesSimpleSelector(child, selector)) {
                        results.push(child);
                    }
                    walk(child);
                }
            };
            walk(this);
            return results;
        }
        querySelector(selector) {
            return this.querySelectorAll(selector)[0] || null;
        }
        closest(selector) {
            let cur = this;
            while (cur && cur.nodeType === 1) {
                if (matchesSimpleSelector(cur, selector)) return cur;
                cur = cur.parentNode;
            }
            return null;
        }
        getBoundingClientRect() {
            return { top: 0, height: 40 };
        }
        reset() {
            this.resetCount = (this.resetCount || 0) + 1;
            for (const input of this.querySelectorAll('input')) {
                input.value = '';
            }
        }
    }

    const docBus = new EventTarget();
    const doc = {
        documentElement: null,
        head: null,
        body: null,
        activeElement: null,
        title: '',
        createElement: (tag) => new MockElement(tag),
        createTextNode: (text) => {
            const n = new MockNode(3);
            n.textContent = String(text);
            return n;
        },
        createDocumentFragment: () => new MockNode(11),
        getElementById: (id) => doc.documentElement.querySelector(`#${id}`),
        querySelector: (sel) => doc.documentElement.querySelector(sel),
        querySelectorAll: (sel) => doc.documentElement.querySelectorAll(sel),
        addEventListener: (...args) => docBus.addEventListener(...args),
        removeEventListener: (...args) => docBus.removeEventListener(...args),
        dispatchEvent: (ev) => docBus.dispatchEvent(ev)
    };

    doc.documentElement = new MockElement('html');
    doc.head = new MockElement('head');
    doc.body = new MockElement('body');
    doc.documentElement.appendChild(doc.head);
    doc.documentElement.appendChild(doc.body);

    const winBus = new EventTarget();
    const win = {
        location: { hash: '#/' },
        getComputedStyle: (el) => ({
            display: el?.style?.display || 'block',
            visibility: el?.style?.visibility || 'visible'
        }),
        addEventListener: (...args) => winBus.addEventListener(...args),
        removeEventListener: (...args) => winBus.removeEventListener(...args),
        dispatchEvent: (ev) => winBus.dispatchEvent(ev)
    };

    return { doc, win, MockElement, MockNode };
}

function makeEvent(type, props = {}, target = null) {
    const ev = new Event(type, { bubbles: true, cancelable: true });
    for (const [k, v] of Object.entries(props)) {
        ev[k] = v;
    }
    if (target) {
        Object.defineProperty(ev, 'target', { value: target, configurable: true });
    }
    return ev;
}

function withGlobals(overrides, fn) {
    const saved = new Map();
    for (const [key, value] of Object.entries(overrides)) {
        saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
        Object.defineProperty(globalThis, key, {
            value,
            writable: true,
            configurable: true
        });
    }
    const restore = () => {
        for (const [key, desc] of saved.entries()) {
            if (desc) {
                Object.defineProperty(globalThis, key, desc);
            } else {
                delete globalThis[key];
            }
        }
    };
    try {
        const res = fn();
        if (res && typeof res.then === 'function') {
            return res.finally(restore);
        }
        restore();
        return res;
    } catch (error) {
        restore();
        throw error;
    }
}

function createImmediateTimers() {
    let nextId = 1;
    const callbacks = new Map();
    return {
        setTimeout: (fn) => {
            const id = nextId++;
            callbacks.set(id, fn);
            return id;
        },
        clearTimeout: (id) => {
            callbacks.delete(id);
        },
        flushAll: () => {
            for (const [id, fn] of [...callbacks.entries()]) {
                callbacks.delete(id);
                fn();
            }
        },
        pendingCount: () => callbacks.size
    };
}

describe('fluxos criticos de interface (mocks deterministicos sem rede)', () => {
    afterEach(() => {
        appState.resetAll(new Date(2026, 4, 15));
    });

    it('gerencia focus trap, Escape, backdrop e retorno de foco em modal-a11y', async () => {
        const { doc, win, MockElement } = createDomEnvironment();
        await withGlobals(
            { document: doc, window: win, HTMLElement: MockElement },
            async () => {
                const { createModalController, getFocusableElements } = await import('../src/js/components/modal-a11y.js');

                assert.deepEqual(getFocusableElements(null), []);

                const trigger = doc.createElement('button');
                const modal = doc.createElement('div');
                const closeBtn = doc.createElement('button');
                const input = doc.createElement('input');
                const hiddenBtn = doc.createElement('button');
                hiddenBtn.hidden = true;
                modal.appendChild(closeBtn);
                modal.appendChild(input);
                modal.appendChild(hiddenBtn);
                doc.body.appendChild(trigger);
                doc.body.appendChild(modal);

                let closeCallbacks = 0;
                const controller = createModalController({
                    modalElement: modal,
                    closeButton: closeBtn,
                    closeOnBackdrop: true,
                    openClass: 'visible',
                    hiddenClass: 'hidden',
                    onClose: () => {
                        closeCallbacks += 1;
                    }
                });

                controller.open({ returnFocusTo: trigger, initialFocus: input });
                assert.equal(controller.isOpen(), true);
                assert.equal(modal.getAttribute('aria-hidden'), 'false');
                assert.equal(modal.classList.contains('visible'), true);
                assert.equal(modal.classList.contains('hidden'), false);
                assert.equal(doc.activeElement, input);

                // Tab do ultimo elemento volta para o primeiro
                doc.dispatchEvent(makeEvent('keydown', { key: 'Tab', shiftKey: false }));
                assert.equal(doc.activeElement, closeBtn);

                // Shift+Tab do primeiro volta para o ultimo
                doc.dispatchEvent(makeEvent('keydown', { key: 'Tab', shiftKey: true }));
                assert.equal(doc.activeElement, input);

                // Escape fecha e devolve foco ao acionador
                doc.dispatchEvent(makeEvent('keydown', { key: 'Escape' }));
                assert.equal(controller.isOpen(), false);
                assert.equal(modal.getAttribute('aria-hidden'), 'true');
                assert.equal(closeCallbacks, 1);
                assert.equal(doc.activeElement, trigger);

                // Backdrop click fecha
                controller.open({ returnFocusTo: trigger });
                modal.dispatchEvent(makeEvent('click', {}, modal));
                assert.equal(controller.isOpen(), false);

                // Modal sem elementos focaveis recebe tabindex -1
                const emptyModal = doc.createElement('div');
                doc.body.appendChild(emptyModal);
                const emptyCtrl = createModalController({ modalElement: emptyModal });
                emptyCtrl.open();
                assert.equal(emptyModal.getAttribute('tabindex'), '-1');
                assert.equal(doc.activeElement, emptyModal);
                doc.dispatchEvent(makeEvent('keydown', { key: 'Tab' }));
                emptyCtrl.destroy();
                controller.destroy();
            }
        );
    });

    it('exibe toasts acessiveis com limite de pilha e resolve dialogos de confirmacao', async () => {
        const { doc, win, MockElement } = createDomEnvironment();
        const timers = createImmediateTimers();

        await withGlobals(
            {
                document: doc,
                window: win,
                HTMLElement: MockElement,
                setTimeout: timers.setTimeout,
                clearTimeout: timers.clearTimeout
            },
            async () => {
                const { showConfirmDialog, showToast } = await import('../src/js/components/feedback.js');

                assert.equal(showToast('   '), null);
                for (let i = 1; i <= 5; i += 1) {
                    showToast(`Msg ${i}`, i === 5 ? 'error' : 'info');
                }
                const region = doc.getElementById('app-toast-region');
                assert.equal(region.children.length, 4);
                const lastToast = region.children[3];
                assert.equal(lastToast.getAttribute('role'), 'alert');
                assert.equal(lastToast.getAttribute('aria-live'), 'assertive');

                const closeToastBtn = lastToast.querySelector('.app-toast-close');
                closeToastBtn.click();
                assert.equal(region.children.length, 3);
                timers.flushAll();
                assert.equal(region.children.length, 0);

                let undone = false;
                const undoToast = showToast('Item excluido.', {
                    type: 'info',
                    action: {
                        label: 'Desfazer',
                        onClick: () => {
                            undone = true;
                        }
                    }
                });
                const undoBtn = undoToast.querySelector('.app-toast-action');
                assert.ok(undoBtn);
                undoBtn.click();
                assert.equal(undone, true);
                assert.equal(region.children.length, 0);

                assert.equal(await showConfirmDialog(''), false);

                const p1 = showConfirmDialog({ title: 'Acao', message: 'Confirmar?', danger: true });
                const p2 = showConfirmDialog({ title: 'Segunda', message: 'Substituir?' });
                assert.equal(await p1, false);

                const confirmBtn = doc.querySelector('.confirm-dialog-btn--confirm');
                confirmBtn.click();
                assert.equal(await p2, true);
            }
        );
    });

    it('carrega rotas no router, aborta requisicoes obsoletas e captura falhas com ErrorBoundary', async () => {
        const { doc, win, MockElement, MockNode } = createDomEnvironment();
        const appContainer = doc.createElement('main');
        appContainer.id = 'app';
        const navLinkHome = doc.createElement('a');
        navLinkHome.className = 'nav-link';
        navLinkHome.setAttribute('href', '#/');
        const navLinkPlanos = doc.createElement('a');
        navLinkPlanos.className = 'nav-link';
        navLinkPlanos.setAttribute('href', '#/planos');
        const nav = doc.createElement('nav');
        nav.className = 'app-nav';
        nav.appendChild(navLinkHome);
        nav.appendChild(navLinkPlanos);
        doc.body.appendChild(nav);
        doc.body.appendChild(appContainer);

        const fetchCalls = [];
        const mockFetch = (url, opts = {}) => {
            fetchCalls.push({ url, signal: opts.signal });
            if (url.includes('404')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    text: async () => '<section class="not-found"><h2>404</h2></section>'
                });
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                text: async () => '<section><h1>Inicio Demo</h1><script>alert(1)</script></section>'
            });
        };

        await withGlobals(
            {
                document: doc,
                window: win,
                HTMLElement: MockElement,
                Element: MockElement,
                Node: MockNode,
                Document: Object,
                fetch: mockFetch
            },
            async () => {
                const { loadPage, onNavigate } = await import('../src/js/router/router.js');
                onNavigate('/desconhecida');
                assert.equal(win.location.hash, '#/desconhecida');

                onNavigate('/');
                assert.equal(win.location.hash, '#/');
                await loadPage();

                assert.equal(navLinkHome.getAttribute('aria-current'), 'page');
                assert.equal(appContainer.textContent.includes('<script>'), false);
                assert.equal(appContainer.textContent.includes('Inicio Demo'), true);

                // Navegacao rapida com fetch lento aborta requisicao anterior
                let resolveFirst;
                globalThis.fetch = (url, opts) => {
                    fetchCalls.push({ url, signal: opts.signal });
                    if (fetchCalls.length === 2) {
                        return new Promise((resolve, reject) => {
                            resolveFirst = resolve;
                            opts.signal.addEventListener('abort', () => {
                                const err = new Error('Aborted');
                                err.name = 'AbortError';
                                reject(err);
                            });
                        });
                    }
                    return Promise.resolve({
                        ok: true,
                        status: 200,
                        text: async () => '<h2>Pagina 404</h2>'
                    });
                };

                win.location.hash = '#/inexistente';
                const pSlow = loadPage();
                win.location.hash = '#/outra-404';
                await loadPage();
                await pSlow;
                assert.equal(fetchCalls[1].signal.aborted, true);
                assert.equal(doc.activeElement, appContainer);
                if (resolveFirst) resolveFirst({ ok: true, status: 200, text: async () => '' });

                // Falha de rede exibe fallback acessivel do ErrorBoundary
                globalThis.fetch = () => Promise.reject(new Error('Offline'));
                win.location.hash = '#/';
                await loadPage();
                const alertCard = appContainer.querySelector('[role="alert"]');
                assert.ok(alertCard);
            }
        );
    });

    it('inicializa abas, journal (com bloqueio de view invalida) e fallback do grafico contra DOM Clobbering', async () => {
        const { doc, win, MockElement, MockNode } = createDomEnvironment();
        const timers = createImmediateTimers();

        // Estrutura para initTabs + initJournal
        const tabsContainer = doc.createElement('div');
        tabsContainer.className = 'tabs-container';
        const tabNav = doc.createElement('div');
        tabNav.className = 'tab-nav';
        const tb1 = doc.createElement('button');
        tb1.className = 'tab-button active';
        tb1.dataset.tabTarget = 'panel-1';
        const tb2 = doc.createElement('button');
        tb2.className = 'tab-button';
        tb2.dataset.tabTarget = 'panel-2';
        const p1 = doc.createElement('div');
        p1.className = 'tab-content';
        p1.id = 'panel-1';
        const p2 = doc.createElement('div');
        p2.className = 'tab-content';
        p2.id = 'panel-2';
        tabNav.appendChild(tb1);
        tabNav.appendChild(tb2);
        tabsContainer.appendChild(tabNav);
        tabsContainer.appendChild(p1);
        tabsContainer.appendChild(p2);

        const bujoNav = doc.createElement('nav');
        bujoNav.id = 'bujo-nav';
        const bTab1 = doc.createElement('a');
        bTab1.id = 'tab-dash';
        bTab1.className = 'bujo-nav-link active';
        bTab1.dataset.view = 'dashboard';
        const bTabBad = doc.createElement('a');
        bTabBad.id = 'tab-bad';
        bTabBad.className = 'bujo-nav-link';
        bTabBad.dataset.view = '../secrets';
        bujoNav.appendChild(bTab1);
        bujoNav.appendChild(bTabBad);
        const bujoContent = doc.createElement('div');
        bujoContent.id = 'bujo-content';

        const finContainer = doc.createElement('div');
        finContainer.id = 'finance-chart-container';
        const habContainer = doc.createElement('div');
        habContainer.id = 'habits-chart-container';

        doc.body.appendChild(tabsContainer);
        doc.body.appendChild(bujoNav);
        doc.body.appendChild(bujoContent);
        doc.body.appendChild(finContainer);
        doc.body.appendChild(habContainer);

        const clobberedFrappe = new MockElement('div');

        await withGlobals(
            {
                document: doc,
                window: win,
                HTMLElement: MockElement,
                Element: MockElement,
                Node: MockNode,
                Document: Object,
                frappe: clobberedFrappe,
                setTimeout: timers.setTimeout,
                clearTimeout: timers.clearTimeout,
                fetch: (url) => {
                    if (url.endsWith('.css')) {
                        return Promise.resolve({ ok: false, status: 404 });
                    }
                    return Promise.resolve({
                        ok: true,
                        status: 200,
                        text: async () => '<div><h2>Painel Bujo</h2></div>'
                    });
                }
            },
            async () => {
                const { initTabs } = await import('../src/js/components/tabs.js');
                const { initJournal } = await import('../src/js/components/journal.js');
                const { default: initGraphView } = await import('../src/js/bujo/graph.js');

                const disposeTabs = initTabs();
                assert.equal(tb1.getAttribute('role'), 'tab');
                assert.equal(p1.getAttribute('role'), 'tabpanel');
                tb2.click();
                assert.equal(tb2.getAttribute('aria-selected'), 'true');
                disposeTabs();

                const disposeJournal = initJournal();
                await new Promise((r) => queueMicrotask(r));
                await new Promise((r) => queueMicrotask(r));
                assert.equal(bujoContent.textContent.includes('Painel Bujo'), true);

                // Tentativa de carregar visao fora da whitelist exibe cartao seguro
                bTabBad.click();
                assert.equal(bujoContent.textContent.includes('Seção não encontrada'), true);
                disposeJournal();

                // GraphView renderiza graficos locais sem injetar script externo e sem depender de globalThis.frappe
                const disposeGraph = initGraphView();
                assert.equal(doc.head.querySelector('script'), null);
                assert.ok(finContainer.querySelector('.fallback-bar-list'));
                assert.ok(habContainer.querySelector('.fallback-bar-list, .log-entry-placeholder'));
                const now = new Date();
                const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                appState.dispatchSliceAction('bujo', {
                    type: 'bujo/addHabit',
                    monthKey: currentMonthKey,
                    name: 'Leitura',
                    year: now.getFullYear(),
                    monthIndex: now.getMonth()
                });
                assert.ok(habContainer.querySelector('.fallback-bar-list'));
                disposeGraph();
            }
        );
    });

    it('executa fluxos completos de planos, upload de momentos, galeria, audio e entrada demo', async () => {
        const { doc, win, MockElement, MockNode } = createDomEnvironment();
        const timers = createImmediateTimers();

        // Setup DOM de Planos
        const plansRoot = doc.createElement('section');
        const addPlanForm = doc.createElement('form');
        addPlanForm.id = 'add-plan-form';
        const newPlanText = doc.createElement('input');
        newPlanText.id = 'new-plan-text';
        const newPlanDate = doc.createElement('input');
        newPlanDate.id = 'new-plan-date';
        addPlanForm.appendChild(newPlanText);
        addPlanForm.appendChild(newPlanDate);

        const plansList = doc.createElement('ul');
        plansList.id = 'plans-list';
        const progressContainer = doc.createElement('div');
        progressContainer.id = 'plans-progress-container';
        const progressBar = doc.createElement('div');
        progressBar.id = 'plans-progress-bar';
        const progressText = doc.createElement('span');
        progressText.id = 'plans-progress-text';
        const importInput = doc.createElement('input');
        importInput.id = 'import-file-input';
        const settingsBtn = doc.createElement('button');
        settingsBtn.id = 'settings-btn';
        const settingsDropdown = doc.createElement('div');
        settingsDropdown.id = 'settings-dropdown';
        const exportBtn = doc.createElement('button');
        exportBtn.id = 'dropdown-export-btn';
        const resetPlansBtn = doc.createElement('button');
        resetPlansBtn.id = 'dropdown-reset-plans-btn';

        const subtaskModal = doc.createElement('div');
        subtaskModal.id = 'subtask-modal';
        const modalTitle = doc.createElement('h3');
        modalTitle.id = 'modal-title';
        const modalSubtaskList = doc.createElement('ul');
        modalSubtaskList.id = 'modal-subtask-list';
        const modalAddForm = doc.createElement('form');
        modalAddForm.id = 'modal-add-subtask-form';
        const newSubtaskInput = doc.createElement('input');
        newSubtaskInput.id = 'new-subtask-text';
        const modalCloseBtn = doc.createElement('button');
        modalCloseBtn.id = 'modal-close-btn';
        subtaskModal.appendChild(modalTitle);
        subtaskModal.appendChild(modalSubtaskList);
        modalAddForm.appendChild(newSubtaskInput);
        subtaskModal.appendChild(modalAddForm);
        subtaskModal.appendChild(modalCloseBtn);

        const planActionsPopover = doc.createElement('div');
        planActionsPopover.id = 'plan-actions-popover';
        planActionsPopover.className = 'hidden';
        const popSubtasksBtn = doc.createElement('button');
        popSubtasksBtn.id = 'popover-plan-subtasks-btn';
        const popUpBtn = doc.createElement('button');
        popUpBtn.id = 'popover-plan-up-btn';
        const popDownBtn = doc.createElement('button');
        popDownBtn.id = 'popover-plan-down-btn';
        const popEditBtn = doc.createElement('button');
        popEditBtn.id = 'popover-plan-edit-btn';
        const popDeleteBtn = doc.createElement('button');
        popDeleteBtn.id = 'popover-plan-delete-btn';
        planActionsPopover.appendChild(popSubtasksBtn);
        planActionsPopover.appendChild(popUpBtn);
        planActionsPopover.appendChild(popDownBtn);
        planActionsPopover.appendChild(popEditBtn);
        planActionsPopover.appendChild(popDeleteBtn);

        plansRoot.appendChild(addPlanForm);
        plansRoot.appendChild(plansList);
        plansRoot.appendChild(progressContainer);
        plansRoot.appendChild(progressBar);
        plansRoot.appendChild(progressText);
        plansRoot.appendChild(importInput);
        plansRoot.appendChild(settingsBtn);
        plansRoot.appendChild(settingsDropdown);
        plansRoot.appendChild(exportBtn);
        plansRoot.appendChild(resetPlansBtn);
        plansRoot.appendChild(subtaskModal);
        plansRoot.appendChild(planActionsPopover);

        // Setup DOM de Moments Modal
        const addMomentBtn = doc.createElement('button');
        addMomentBtn.id = 'desktop-add-moment-btn';
        const momentModal = doc.createElement('div');
        momentModal.id = 'add-moment-modal';
        const closeModalBtn = doc.createElement('button');
        closeModalBtn.id = 'close-modal-btn';
        const uploadForm = doc.createElement('form');
        uploadForm.id = 'upload-form';
        const imageInput = doc.createElement('input');
        imageInput.id = 'image-input';
        const captionInput = doc.createElement('input');
        captionInput.id = 'caption-input';
        uploadForm.appendChild(imageInput);
        uploadForm.appendChild(captionInput);
        momentModal.appendChild(closeModalBtn);
        momentModal.appendChild(uploadForm);

        // Setup DOM de Galeria + #media-viewer compartilhado
        const galleryGrid = doc.createElement('div');
        galleryGrid.className = 'gallery-grid-page';
        const gBtn1 = doc.createElement('button');
        gBtn1.className = 'gallery-item-btn';
        const gImg1 = doc.createElement('img');
        gImg1.setAttribute('src', './assets/img/galeria/galeria-1.webp');
        gImg1.setAttribute('alt', 'Ilustracao 1');
        gBtn1.appendChild(gImg1);
        const gBtn2 = doc.createElement('button');
        gBtn2.className = 'gallery-item-btn';
        const gImg2 = doc.createElement('img');
        gImg2.setAttribute('src', 'javascript:alert(1)');
        gImg2.setAttribute('alt', 'Maliciosa');
        gBtn2.appendChild(gImg2);
        galleryGrid.appendChild(gBtn1);
        galleryGrid.appendChild(gBtn2);

        const mediaViewer = doc.createElement('div');
        mediaViewer.id = 'media-viewer';
        const viewerImg = doc.createElement('img');
        viewerImg.id = 'media-viewer-img';
        const viewerCaption = doc.createElement('p');
        viewerCaption.id = 'media-viewer-caption';
        const viewerCounter = doc.createElement('p');
        viewerCounter.id = 'media-viewer-counter';
        const closeViewerBtn = doc.createElement('button');
        closeViewerBtn.id = 'media-viewer-close';
        closeViewerBtn.className = 'media-viewer-close';
        const prevViewerBtn = doc.createElement('button');
        prevViewerBtn.id = 'media-viewer-prev';
        const nextViewerBtn = doc.createElement('button');
        nextViewerBtn.id = 'media-viewer-next';
        mediaViewer.appendChild(viewerImg);
        mediaViewer.appendChild(viewerCaption);
        mediaViewer.appendChild(viewerCounter);
        mediaViewer.appendChild(closeViewerBtn);
        mediaViewer.appendChild(prevViewerBtn);
        mediaViewer.appendChild(nextViewerBtn);

        // Setup DOM de Audio
        const audioPlayer = doc.createElement('div');
        audioPlayer.className = 'custom-audio-player';
        const audioEl = doc.createElement('audio');
        audioEl.className = 'audio-element';
        audioEl.paused = true;
        audioEl.duration = 100;
        audioEl.currentTime = 0;
        audioEl.play = () => {
            audioEl.paused = false;
            return Promise.resolve();
        };
        audioEl.pause = () => {
            audioEl.paused = true;
        };
        const playBtn = doc.createElement('button');
        playBtn.className = 'play-pause-btn';
        playBtn.appendChild(doc.createElement('i'));
        const audioBar = doc.createElement('div');
        audioBar.className = 'progress-bar';
        const audioProg = doc.createElement('div');
        audioProg.className = 'progress-container';
        const timeDisplay = doc.createElement('span');
        timeDisplay.className = 'time-display';
        audioPlayer.appendChild(audioEl);
        audioPlayer.appendChild(playBtn);
        audioPlayer.appendChild(audioBar);
        audioPlayer.appendChild(audioProg);
        audioPlayer.appendChild(timeDisplay);

        // Setup DOM de Login
        const loginForm = doc.createElement('form');
        loginForm.id = 'login-form';
        const demoUserName = doc.createElement('input');
        demoUserName.id = 'demo-user-name';
        demoUserName.value = 'Visitante Teste';
        loginForm.appendChild(demoUserName);

        doc.body.appendChild(plansRoot);
        doc.body.appendChild(addMomentBtn);
        doc.body.appendChild(momentModal);
        doc.body.appendChild(galleryGrid);
        doc.body.appendChild(mediaViewer);
        doc.body.appendChild(audioPlayer);
        doc.body.appendChild(loginForm);

        class MockFileReader {
            readAsText(file) {
                if (file._content === 'ERROR') {
                    this.onerror?.();
                    return;
                }
                this.onload?.({ target: { result: file._content } });
            }
            readAsDataURL(file) {
                this.onload?.({ target: { result: file._dataUrl } });
            }
        }

        await withGlobals(
            {
                document: doc,
                window: win,
                HTMLElement: MockElement,
                Element: MockElement,
                Node: MockNode,
                Document: Object,
                HTMLFormElement: MockElement,
                FileReader: MockFileReader,
                CustomEvent: class MockCustomEvent extends Event {
                    constructor(name, opts = {}) {
                        super(name, opts);
                        this.detail = opts.detail;
                    }
                },
                setTimeout: timers.setTimeout,
                clearTimeout: timers.clearTimeout
            },
            async () => {
                const { initPlansPage } = await import('../src/js/components/plans.js');
                const { initModal } = await import('../src/js/moments/modal.js');
                const { initLightbox } = await import('../src/js/components/gallery.js');
                const { initCustomAudioPlayers } = await import('../src/js/components/audio.js');
                const { initLoginPage } = await import('../src/js/components/login.js');

                // Planos
                const disposePlans = initPlansPage();
                const initialPlanCount = plansService.getPlans().length;
                newPlanText.value = 'Plano UI Demo';
                addPlanForm.dispatchEvent(makeEvent('submit'));
                assert.equal(plansService.getPlans().length, initialPlanCount + 1);

                // Abre modal de subtarefas pelo corpo do plano e reordena via popover de acoes
                const firstPlanItem = plansList.querySelector('.plan-item');
                firstPlanItem.querySelector('.plan-body-btn').dispatchEvent(makeEvent('click', {}, firstPlanItem.querySelector('.plan-body-btn')));
                assert.equal(subtaskModal.classList.contains('visible'), true);
                newSubtaskInput.value = 'Etapa UI';
                modalAddForm.dispatchEvent(makeEvent('submit'));
                assert.equal(plansService.getPlans()[0].subtasks.length, 1);
                modalCloseBtn.click();

                const firstIdBeforeMove = plansService.getPlans()[0].id;
                const secondIdBeforeMove = plansService.getPlans()[1].id;
                const firstMoreBtn = plansList.querySelector('.plan-item .plan-more-btn');
                assert.ok(firstMoreBtn);
                firstMoreBtn.dispatchEvent(makeEvent('click', {}, firstMoreBtn));
                assert.equal(planActionsPopover.classList.contains('hidden'), false);
                popDownBtn.dispatchEvent(makeEvent('click', {}, popDownBtn));
                assert.equal(plansService.getPlans()[0].id, secondIdBeforeMove);
                assert.equal(plansService.getPlans()[1].id, firstIdBeforeMove);

                // Rejeita importacao invalida antes da leitura (extensao, MIME, vazio, tamanho > 256 KB)
                importInput.files = [{ name: 'bad.txt', type: 'text/plain', size: 10, _content: '[]' }];
                importInput.dispatchEvent(makeEvent('change'));
                importInput.files = [{ name: 'bad.json', type: 'text/html', size: 10, _content: '[]' }];
                importInput.dispatchEvent(makeEvent('change'));
                importInput.files = [{ name: 'empty.json', type: 'application/json', size: 0, _content: '' }];
                importInput.dispatchEvent(makeEvent('change'));
                importInput.files = [{ name: 'huge.json', type: 'application/json', size: 300 * 1024, _content: '[]' }];
                importInput.dispatchEvent(makeEvent('change'));
                assert.equal(plansService.getPlans().length, initialPlanCount + 1);

                // Exportacao JSON
                exportBtn.click();
                disposePlans();

                // Moments Modal: abertura direta para o formulario, Escape com retorno de foco, bloqueio de SVG/tamanho, aceita PNG raster
                const disposeModal = initModal();
                const beforeMoments = momentsService.getMoments().length;
                momentModal.classList.add('hidden');
                momentModal.setAttribute('aria-hidden', 'true');
                addMomentBtn.click();
                assert.equal(momentModal.classList.contains('hidden'), false);
                assert.equal(momentModal.getAttribute('aria-hidden'), 'false');
                assert.equal(doc.activeElement, imageInput);

                doc.dispatchEvent(makeEvent('keydown', { key: 'Escape' }));
                assert.equal(momentModal.classList.contains('hidden'), true);
                assert.equal(momentModal.getAttribute('aria-hidden'), 'true');
                assert.equal(doc.activeElement, addMomentBtn);

                addMomentBtn.click();

                imageInput.files = [{ type: 'image/svg+xml', size: 100, _dataUrl: 'data:image/svg+xml,<svg/>' }];
                uploadForm.dispatchEvent(makeEvent('submit'));
                assert.equal(momentsService.getMoments().length, beforeMoments);

                imageInput.files = [{ type: 'image/png', size: 2 * 1024 * 1024, _dataUrl: 'data:image/png;base64,AA==' }];
                uploadForm.dispatchEvent(makeEvent('submit'));
                assert.equal(momentsService.getMoments().length, beforeMoments);

                captionInput.value = 'Foto Raster Segura';
                imageInput.files = [{ type: 'image/png', size: 1024, _dataUrl: 'data:image/png;base64,iVBORw0KGgo=' }];
                uploadForm.dispatchEvent(makeEvent('submit'));
                assert.equal(momentsService.getMoments().length, beforeMoments + 1);
                disposeModal();

                // Galeria via Media Viewer compartilhado
                const disposeGallery = initLightbox();
                gBtn1.dispatchEvent(makeEvent('click', {}, gBtn1));
                assert.equal(mediaViewer.classList.contains('is-open'), true);
                assert.equal(viewerImg.getAttribute('src'), './assets/img/galeria/galeria-1.webp');
                nextViewerBtn.click();
                assert.equal(viewerImg.getAttribute('src'), null); // javascript: bloqueado
                closeViewerBtn.click();
                assert.equal(mediaViewer.classList.contains('is-open'), false);
                disposeGallery();

                // Audio Player
                const disposeAudio = initCustomAudioPlayers();
                playBtn.click();
                await Promise.resolve();
                assert.equal(audioEl.paused, false);
                assert.equal(playBtn.getAttribute('aria-pressed'), 'true');
                audioProg.dispatchEvent(makeEvent('keydown', { key: 'ArrowRight' }));
                assert.equal(audioEl.currentTime, 5);
                audioProg.dispatchEvent(makeEvent('keydown', { key: 'End' }));
                assert.equal(audioEl.currentTime, 100);
                audioProg.dispatchEvent(makeEvent('keydown', { key: 'Home' }));
                assert.equal(audioEl.currentTime, 0);
                audioEl.dispatchEvent(new Event('ended'));
                assert.equal(playBtn.getAttribute('aria-pressed'), 'false');
                disposeAudio();

                // Login
                const disposeLogin = initLoginPage();
                loginForm.dispatchEvent(makeEvent('submit'));
                assert.equal(bujoService.getUserName(), 'Visitante Teste');
                assert.equal(win.location.hash, '#/');
                disposeLogin();

                timers.flushAll();
            }
        );
    });

    it('gerencia quick-add e auxiliares de topbar, FAB e acao primaria do shell', async () => {
        const { doc, win, MockElement, MockNode } = createDomEnvironment();
        const timers = createImmediateTimers();

        const topbarTitle = doc.createElement('h2');
        topbarTitle.id = 'topbar-title';
        const topbarBrandMark = doc.createElement('span');
        topbarBrandMark.id = 'topbar-brand-mark';
        const topbarActions = doc.createElement('div');
        topbarActions.id = 'topbar-actions';
        const appFab = doc.createElement('button');
        appFab.id = 'app-fab';
        appFab.hidden = true;
        const primaryActionBtn = doc.createElement('button');
        primaryActionBtn.id = 'journal-primary-action';
        primaryActionBtn.hidden = true;
        const primaryLabel = doc.createElement('span');
        primaryLabel.className = 'page-primary-action-label';
        primaryActionBtn.appendChild(primaryLabel);

        doc.body.appendChild(topbarTitle);
        doc.body.appendChild(topbarBrandMark);
        doc.body.appendChild(topbarActions);
        doc.body.appendChild(appFab);
        doc.body.appendChild(primaryActionBtn);

        await withGlobals(
            {
                document: doc,
                window: win,
                HTMLElement: MockElement,
                Element: MockElement,
                Node: MockNode,
                Document: Object,
                HTMLFormElement: MockElement,
                setTimeout: timers.setTimeout,
                clearTimeout: timers.clearTimeout
            },
            async () => {
                const { setTopbar, setFab, setPagePrimaryAction } = await import('../src/js/router/navigation.js');
                const { openQuickAddDialog } = await import('../src/js/components/quick-add.js');

                const topBtn = doc.createElement('button');
                setTopbar({ title: 'Planos', showBrandMark: false, actions: [topBtn] }, doc);
                assert.equal(topbarTitle.textContent, 'Planos');
                assert.equal(topbarBrandMark.hidden, true);
                assert.equal(topbarActions.children.length, 1);

                let fabClicks = 0;
                setFab({ label: 'Novo', onClick: () => { fabClicks += 1; } }, doc);
                assert.equal(appFab.hidden, false);
                assert.equal(doc.body.classList.contains('has-fab'), true);
                appFab.click();
                assert.equal(fabClicks, 1);

                let primaryClicks = 0;
                setPagePrimaryAction({ label: 'Nova coleta', onClick: () => { primaryClicks += 1; } }, doc);
                assert.equal(primaryLabel.textContent, 'Nova coleta');
                assert.equal(primaryActionBtn.hidden, false);
                primaryActionBtn.click();
                assert.equal(primaryClicks, 1);
                assert.equal(fabClicks, 1);

                setPagePrimaryAction(null, doc);
                assert.equal(primaryActionBtn.hidden, true);
                assert.equal(appFab.hidden, true);

                let addedDateKey = '';
                const testDate = new Date(2026, 11, 14);
                const instance = openQuickAddDialog({
                    date: testDate,
                    title: 'Novo registro rápido',
                    triggerEl: topBtn,
                    onAdded: (key) => { addedDateKey = key; },
                    doc
                });
                assert.ok(instance);
                assert.equal(instance.overlay.classList.contains('visible'), true);

                // Bloqueia envio em branco e aceita envio preenchido
                instance.textInput.value = '   ';
                instance.form.dispatchEvent(makeEvent('submit'));
                assert.equal(addedDateKey, '');

                instance.textInput.value = 'Revisar testes automatizados';
                instance.form.dispatchEvent(makeEvent('submit'));
                assert.equal(addedDateKey, '2026-12-14');
                assert.equal(instance.overlay.classList.contains('visible'), false);
                instance.destroy();

                timers.flushAll();
            }
        );
    });

    it('gerencia Humor do mes e Gratidao de hoje no Resumo via dialogos/sheets separados com desfazer', async () => {
        const { doc, win, MockElement, MockNode } = createDomEnvironment();
        const timers = createImmediateTimers();
        const refDate = new Date(2026, 11, 14);
        appState.resetAll(refDate);

        // DOM minimo necessario para initDashboardView (incluindo Capa, Hoje, Habitos, Financas, Humor e Gratidao + Modais)
        const createById = (tag, id, cls = '') => {
            const el = doc.createElement(tag);
            el.id = id;
            if (cls) el.className = cls;
            return el;
        };

        const root = createById('div', 'dashboard-container');
        const monthCover = createById('section', 'month-cover');
        const coverTitle = createById('h2', 'month-cover-title');
        const coverYear = createById('p', 'month-cover-year');
        const coverNote = createById('p', 'month-cover-note');
        const coverCaption = createById('p', 'month-cover-caption');
        const coverDots = createById('ol', 'month-dots');
        const coverStats = createById('ul', 'month-cover-stats');
        monthCover.appendChild(coverTitle);
        monthCover.appendChild(coverYear);
        monthCover.appendChild(coverNote);
        monthCover.appendChild(coverCaption);
        monthCover.appendChild(coverDots);
        monthCover.appendChild(coverStats);

        const todayDate = createById('p', 'dashboard-today-date');
        const todayCounter = createById('span', 'dashboard-today-counter');
        const todayList = createById('ul', 'daily-log-widget-list');
        const goHabitsBtn = createById('button', 'dashboard-go-habits-btn');
        const habitsWidget = createById('div', 'habits-summary-widget');
        const goFinancesBtn = createById('button', 'dashboard-go-finances-btn');
        const financesWidget = createById('div', 'finances-summary-widget');

        const moodCounter = createById('p', 'dashboard-mood-counter');
        const editMoodBtn = createById('button', 'dashboard-edit-mood-btn');
        const moodTodaySummary = createById('div', 'mood-today-summary');
        const moodLegend = createById('div', 'mood-legend');
        const moodCalendarGrid = createById('div', 'mood-calendar-grid');

        const moodModal = createById('div', 'mood-modal', 'modal-overlay hidden');
        moodModal.setAttribute('aria-hidden', 'true');
        const moodModalClose = createById('button', 'mood-modal-close-btn');
        const moodForm = createById('form', 'mood-form');
        const moodDialogDate = createById('p', 'mood-dialog-date');
        const moodOptionsGroup = createById('div', 'mood-options-group');
        moodOptionsGroup.setAttribute('role', 'radiogroup');
        for (const val of ['4', '3', '2', '1']) {
            const radioBtn = doc.createElement('button');
            radioBtn.className = `mood-radio-btn ${val === '4' ? 'active' : ''}`.trim();
            radioBtn.setAttribute('type', 'button');
            radioBtn.setAttribute('role', 'radio');
            radioBtn.setAttribute('aria-checked', val === '4' ? 'true' : 'false');
            radioBtn.setAttribute('tabindex', val === '4' ? '0' : '-1');
            radioBtn.setAttribute('value', val);
            moodOptionsGroup.appendChild(radioBtn);
        }
        const moodClearBtn = createById('button', 'mood-clear-btn', 'hidden');
        const moodCancelBtn = createById('button', 'mood-cancel-btn');
        moodForm.appendChild(moodDialogDate);
        moodForm.appendChild(moodOptionsGroup);
        moodForm.appendChild(moodClearBtn);
        moodForm.appendChild(moodCancelBtn);
        moodModal.appendChild(moodModalClose);
        moodModal.appendChild(moodForm);

        const editGratitudeBtn = createById('button', 'dashboard-edit-gratitude-btn');
        const editGratitudeLabel = createById('span', 'dashboard-edit-gratitude-label');
        editGratitudeBtn.appendChild(editGratitudeLabel);
        const gratitudeWidget = createById('div', 'gratitude-summary-widget');

        const gratitudeModal = createById('div', 'gratitude-modal', 'modal-overlay hidden');
        gratitudeModal.setAttribute('aria-hidden', 'true');
        const gratitudeModalClose = createById('button', 'gratitude-modal-close-btn');
        const gratitudeForm = createById('form', 'gratitude-form');
        const gratitudeInput1 = createById('input', 'gratitude-input-1');
        const gratitudeInput2 = createById('input', 'gratitude-input-2');
        const gratitudeInput3 = createById('input', 'gratitude-input-3');
        const gratitudeClearBtn = createById('button', 'gratitude-clear-btn', 'hidden');
        const gratitudeCancelBtn = createById('button', 'gratitude-cancel-btn');
        gratitudeForm.appendChild(gratitudeInput1);
        gratitudeForm.appendChild(gratitudeInput2);
        gratitudeForm.appendChild(gratitudeInput3);
        gratitudeForm.appendChild(gratitudeClearBtn);
        gratitudeForm.appendChild(gratitudeCancelBtn);
        gratitudeModal.appendChild(gratitudeModalClose);
        gratitudeModal.appendChild(gratitudeForm);

        const primaryActionBtn = createById('button', 'journal-primary-action');
        primaryActionBtn.hidden = true;

        root.appendChild(monthCover);
        root.appendChild(todayDate);
        root.appendChild(todayCounter);
        root.appendChild(todayList);
        root.appendChild(goHabitsBtn);
        root.appendChild(habitsWidget);
        root.appendChild(goFinancesBtn);
        root.appendChild(financesWidget);
        root.appendChild(moodCounter);
        root.appendChild(editMoodBtn);
        root.appendChild(moodTodaySummary);
        root.appendChild(moodLegend);
        root.appendChild(moodCalendarGrid);
        root.appendChild(editGratitudeBtn);
        root.appendChild(gratitudeWidget);

        doc.body.appendChild(primaryActionBtn);
        doc.body.appendChild(root);
        doc.body.appendChild(moodModal);
        doc.body.appendChild(gratitudeModal);

        await withGlobals(
            {
                document: doc,
                window: win,
                HTMLElement: MockElement,
                Element: MockElement,
                Node: MockNode,
                Document: Object,
                HTMLFormElement: MockElement,
                setTimeout: timers.setTimeout,
                clearTimeout: timers.clearTimeout
            },
            async () => {
                const { default: initDashboardView } = await import('../src/js/bujo/dashboard.js');
                const disposeDashboard = initDashboardView({ referenceDate: refDate });

                // Estado inicial semeado: 14 dias de humor e 3 linhas de gratidao
                assert.equal(moodCounter.textContent, '14 de 31 dias');
                assert.equal(moodLegend.querySelectorAll('.mood-legend-item').length, 5);
                assert.equal(moodCalendarGrid.querySelectorAll('.mood-cal-day:not(.mood-cal-day--empty)').length, 31);
                assert.equal(moodCalendarGrid.querySelectorAll('button').length, 0);
                assert.equal(gratitudeWidget.querySelectorAll('.gratitude-ruled-line').length, 3);
                assert.equal(editMoodBtn.textContent, 'Editar hoje');
                assert.equal(editGratitudeLabel.textContent, 'Editar hoje');

                // Abre modal de Humor, seleciona nivel 2 (Mais ou menos) e salva
                editMoodBtn.click();
                assert.equal(moodModal.classList.contains('visible'), true);
                assert.equal(moodClearBtn.classList.contains('hidden'), false);
                const radio2 = moodOptionsGroup.querySelector('[value="2"]');
                radio2.click();
                assert.equal(radio2.getAttribute('aria-checked'), 'true');
                moodForm.dispatchEvent(makeEvent('submit'));
                assert.equal(moodModal.classList.contains('visible'), false);
                assert.equal(bujoService.getState().moods['2026-12-14'], 2);

                // Desfazer via toast restaura humor anterior (4)
                const undoMoodBtn = doc.getElementById('app-toast-region')?.querySelector('.app-toast-action');
                assert.ok(undoMoodBtn);
                undoMoodBtn.click();
                assert.equal(bujoService.getState().moods['2026-12-14'], 4);

                // Limpar humor de hoje e desfazer
                editMoodBtn.click();
                moodClearBtn.click();
                assert.equal(bujoService.getState().moods['2026-12-14'], undefined);
                assert.equal(editMoodBtn.textContent, 'Registrar hoje');
                const undoClearMoodBtn = doc.getElementById('app-toast-region')?.querySelector('.app-toast-action');
                assert.ok(undoClearMoodBtn);
                undoClearMoodBtn.click();
                assert.equal(bujoService.getState().moods['2026-12-14'], 4);

                // Abre modal de Gratidao, bloqueia envio vazio e salva novas linhas
                editGratitudeBtn.click();
                assert.equal(gratitudeModal.classList.contains('visible'), true);
                gratitudeInput1.value = '   ';
                gratitudeInput2.value = '';
                gratitudeInput3.value = '';
                gratitudeForm.dispatchEvent(makeEvent('submit'));
                assert.equal(gratitudeModal.classList.contains('visible'), true);

                gratitudeInput1.value = '  Cafe especial  ';
                gratitudeInput2.value = 'Leitura tranquila';
                gratitudeInput3.value = '';
                gratitudeForm.dispatchEvent(makeEvent('submit'));
                assert.equal(gratitudeModal.classList.contains('visible'), false);
                assert.deepEqual(bujoService.getState().gratitude['2026-12-14'], [
                    'Cafe especial',
                    'Leitura tranquila',
                    ''
                ]);

                // Remover gratidao exibe estado vazio e permite desfazer
                editGratitudeBtn.click();
                gratitudeClearBtn.click();
                assert.equal(bujoService.getState().gratitude['2026-12-14'], undefined);
                assert.equal(editGratitudeLabel.textContent, 'Escrever hoje');
                assert.ok(gratitudeWidget.querySelector('.empty-state'));
                assert.equal(gratitudeWidget.textContent.includes('Escreva a primeira.'), true);

                const undoClearGratitudeBtn = doc.getElementById('app-toast-region')?.querySelector('.app-toast-action');
                assert.ok(undoClearGratitudeBtn);
                undoClearGratitudeBtn.click();
                assert.equal(gratitudeWidget.querySelectorAll('.gratitude-ruled-line').length, 3);

                disposeDashboard();
                timers.flushAll();
            }
        );
    });
});
