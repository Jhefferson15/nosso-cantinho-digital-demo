import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createErrorBoundary, installGlobalErrorBoundary } from '../src/js/components/error-boundary.js';
import { createTabController, initTabs } from '../src/js/components/tabs.js';
import {
    bindDailyLogInteractions,
    createMonthNavigator,
    createProgressBar,
    createSafeMediaImage,
    formatMonthYearLabel,
    renderDailyLogList,
    updateProgressBar
} from '../src/js/components/ui-shared.js';
import {
    AppError,
    ERROR_CODES,
    ERROR_MESSAGES,
    failResult,
    normalizeError,
    okResult,
    toUserErrorMessage
} from '../src/js/core/errors.js';
import { createEventScope } from '../src/js/core/lifecycle.js';
import {
    configureLogger,
    createLogger,
    normalizeLogLevel
} from '../src/js/core/logger.js';
import { getUtf8ByteLength, inspectJsonStructure, measureJsonNestingDepth, parseJsonSafe } from '../src/js/core/json-security.js';
import { capitalizeFirst, clearElement, renderEmptyState, renderSafeHtml, safeResetForm } from '../src/js/core/dom-helpers.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

function createInteractiveMockDoc() {
    class MockElement extends EventTarget {
        constructor(tagName) {
            super();
            this.tagName = tagName.toUpperCase();
            this.children = [];
            this.childNodes = [];
            this.attributesMap = new Map();
            this.dataset = {};
            this.style = {};
            this.hidden = false;
            this._className = '';
            this._textContent = '';
            this.ownerDocument = doc;
            const self = this;
            this.classList = {
                add: (...cls) => {
                    const set = new Set(self._className.split(/\s+/).filter(Boolean));
                    cls.forEach((c) => set.add(c));
                    self._className = [...set].join(' ');
                },
                remove: (...cls) => {
                    const set = new Set(self._className.split(/\s+/).filter(Boolean));
                    cls.forEach((c) => set.delete(c));
                    self._className = [...set].join(' ');
                },
                toggle: (c, force) => {
                    const set = new Set(self._className.split(/\s+/).filter(Boolean));
                    const next = force !== undefined ? Boolean(force) : !set.has(c);
                    if (next) set.add(c);
                    else set.delete(c);
                    self._className = [...set].join(' ');
                    return next;
                },
                contains: (c) => self._className.split(/\s+/).filter(Boolean).includes(c)
            };
        }
        set className(val) {
            this._className = String(val);
        }
        get className() {
            return this._className;
        }
        set textContent(val) {
            this._textContent = String(val);
            this.children = [];
            this.childNodes = [];
        }
        get textContent() {
            if (this.children.length === 0) return this._textContent;
            return this.children.map((c) => c.textContent).join('');
        }
        setAttribute(name, val) {
            this.attributesMap.set(String(name).toLowerCase(), String(val));
        }
        getAttribute(name) {
            const k = String(name).toLowerCase();
            return this.attributesMap.has(k) ? this.attributesMap.get(k) : null;
        }
        appendChild(child) {
            this.children.push(child);
            this.childNodes.push(child);
            return child;
        }
        replaceChildren(...nodes) {
            this.children = [];
            this.childNodes = [];
            nodes.forEach((n) => this.appendChild(n));
        }
        closest(selector) {
            if (selector === '[role="tab"]' && this.getAttribute('role') === 'tab') {
                return this;
            }
            return null;
        }
        focus() {
            this.focused = true;
        }
    }

    const doc = {
        createElement: (tag) => new MockElement(tag),
        createTextNode: (text) => ({ textContent: String(text) })
    };

    return doc;
}

describe('tratamento padronizado de erros e fronteira de erro na UI', () => {
    it('normaliza erros heterogeneos para AppError com mensagens consistentes', () => {
        const quotaErr = new Error('Storage full');
        quotaErr.name = 'QuotaExceededError';
        const normalizedQuota = normalizeError(quotaErr);
        assert.equal(normalizedQuota.code, ERROR_CODES.STORAGE_WRITE_ERROR);
        assert.equal(normalizedQuota.userMessage, ERROR_MESSAGES[ERROR_CODES.STORAGE_WRITE_ERROR]);

        const syntaxErr = new SyntaxError('Unexpected token');
        const normalizedSyntax = normalizeError(syntaxErr, { defaultCode: ERROR_CODES.STORAGE_READ_ERROR });
        assert.equal(normalizedSyntax.code, ERROR_CODES.CORRUPTED_DATA_ERROR);

        const appErr = new AppError(ERROR_CODES.VALIDATION_ERROR, 'Campo obrigatorio.');
        assert.equal(toUserErrorMessage(appErr), 'Campo obrigatorio.');
        assert.equal(toUserErrorMessage('Mensagem direta'), 'Mensagem direta');

        assert.deepEqual(okResult(42), { ok: true, data: 42 });
        const failed = failResult(new Error('boom'));
        assert.equal(failed.ok, false);
        assert.equal(failed.error.code, ERROR_CODES.UNEXPECTED_ERROR);
    });

    it('captura falhas sincronas e assincronas no ErrorBoundary e aciona retry/reset', async () => {
        const doc = createInteractiveMockDoc();
        const container = doc.createElement('section');
        const logs = [];
        const logger = createLogger('test-eb', {
            level: 'error',
            sink: { error: (entry) => logs.push(entry) }
        });

        let retryCalls = 0;
        let resetCalls = 0;
        const toasts = [];
        const childScope = createEventScope();

        const boundary = createErrorBoundary({
            container,
            doc,
            logger,
            title: 'Falha no modulo',
            notifyToast: (msg, type) => toasts.push({ msg, type }),
            onRetry: () => {
                retryCalls += 1;
            },
            onReset: () => {
                resetCalls += 1;
            }
        });

        const syncOutcome = boundary.run(
            () => {
                throw new Error('Quebra simulada');
            },
            { childScope }
        );

        assert.equal(syncOutcome.ok, false);
        assert.equal(childScope.isAborted(), true);
        assert.equal(logs.length, 1);

        const alertCard = container.children[0];
        assert.equal(alertCard.getAttribute('role'), 'alert');
        assert.ok(alertCard.className.includes('error-boundary-card'));

        const actionsDiv = alertCard.children.find((el) => el.className === 'error-boundary-actions');
        const retryBtn = actionsDiv.children.find((el) => el.className.includes('error-boundary-retry'));
        const resetBtn = actionsDiv.children.find((el) => el.className.includes('error-boundary-reset'));

        retryBtn.dispatchEvent(new Event('click'));
        assert.equal(retryCalls, 1);

        boundary.renderFallback(new AppError(ERROR_CODES.NETWORK_ERROR));
        const refreshedActions = container.children[0].children.find((el) => el.className === 'error-boundary-actions');
        const refreshedResetBtn = refreshedActions.children.find((el) => el.className.includes('error-boundary-reset'));
        refreshedResetBtn.dispatchEvent(new Event('click'));
        assert.equal(resetCalls, 1);

        const asyncOutcome = await boundary.runAsync(
            async () => {
                throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Entrada invalida');
            },
            { mode: 'toast' }
        );
        assert.equal(asyncOutcome.ok, false);
        assert.equal(toasts.length, 1);
        assert.equal(toasts[0].msg, 'Entrada invalida');
        assert.equal(toasts[0].type, 'error');

        const abortController = new AbortController();
        abortController.abort();
        const abortedOutcome = await boundary.runAsync(
            async () => {
                const abortErr = new Error('Aborted');
                abortErr.name = 'AbortError';
                throw abortErr;
            },
            { signal: abortController.signal }
        );
        assert.equal(abortedOutcome.aborted, true);
        boundary.dispose();
    });

    it('instala fronteira global para eventos error e unhandledrejection', () => {
        const bus = new EventTarget();
        const toasts = [];
        const scope = installGlobalErrorBoundary({
            target: bus,
            notifyToast: (msg, type) => toasts.push({ msg, type })
        });

        const errEvent = new Event('error');
        errEvent.error = new Error('Falha global');
        bus.dispatchEvent(errEvent);

        const rejEvent = new Event('unhandledrejection');
        rejEvent.reason = new AppError(ERROR_CODES.NETWORK_ERROR, 'Rede indisponivel');
        bus.dispatchEvent(rejEvent);

        assert.equal(toasts.length, 2);
        assert.equal(toasts[1].msg, 'Rede indisponivel');
        scope.dispose();
    });

    it('reutiliza utilitarios compartilhados de abas, mes, barra de progresso e midia segura', () => {
        const doc = createInteractiveMockDoc();
        const nav = doc.createElement('div');
        const tab1 = doc.createElement('button');
        const tab2 = doc.createElement('button');
        tab1.setAttribute('role', 'tab');
        tab2.setAttribute('role', 'tab');
        const panel1 = doc.createElement('div');
        const panel2 = doc.createElement('div');

        const activated = [];
        const tabController = createTabController({
            container: nav,
            tabs: [tab1, tab2],
            panels: [panel1, panel2],
            getPanelForTab: (tab) => (tab === tab1 ? panel1 : panel2),
            onActivate: (tab) => activated.push(tab === tab1 ? 1 : 2)
        });

        tabController.activate(tab2, true);
        assert.equal(tab2.getAttribute('aria-selected'), 'true');
        assert.equal(panel1.hidden, true);
        assert.equal(panel2.hidden, false);
        assert.equal(tab2.focused, true);
        assert.deepEqual(activated, [2]);
        tabController.dispose();

        const monthEl = doc.createElement('h3');
        const prevBtn = doc.createElement('button');
        const nextBtn = doc.createElement('button');
        const scope = createEventScope();
        const shifts = [];

        const monthNav = createMonthNavigator({
            initialDate: new Date(2026, 5, 1),
            monthYearEl: monthEl,
            prevBtn,
            nextBtn,
            scope,
            onChange: (date) => shifts.push(date.getMonth())
        });
        assert.equal(monthEl.textContent, formatMonthYearLabel(new Date(2026, 5, 1)));
        monthNav.shiftMonth(1);
        assert.deepEqual(shifts, [6]);
        scope.dispose();

        const { container, bar } = createProgressBar({
            percentage: 45,
            ariaLabel: 'Progresso teste',
            text: '45%',
            doc
        });
        assert.equal(container.getAttribute('aria-valuenow'), '45');
        assert.equal(bar.style.width, '45%');

        assert.equal(createSafeMediaImage({ src: 'javascript:alert(1)', alt: 'XSS', doc }), null);
        const safeImg = createSafeMediaImage({
            src: './assets/img/momentos/momento-1.webp',
            alt: 'Momento seguro',
            doc
        });
        assert.ok(safeImg);
        assert.equal(safeImg.getAttribute('src'), './assets/img/momentos/momento-1.webp');
    });

    it('mantem modulos bujo desacoplados de journal.js e localStorage direto', () => {
        const bujoDir = path.join(ROOT_DIR, 'src/js/bujo');
        for (const entry of fs.readdirSync(bujoDir)) {
            if (!entry.endsWith('.js')) continue;
            const content = fs.readFileSync(path.join(bujoDir, entry), 'utf8');
            assert.equal(
                content.includes('components/journal.js'),
                false,
                `${entry} nao deve acoplar-se a components/journal.js`
            );
            assert.equal(
                content.includes('localStorage'),
                false,
                `${entry} nao deve acessar localStorage diretamente`
            );
        }
    });

    it('cobre casos complementares de AppError, ErrorBoundary, ui-shared, lifecycle, logger e json-security', () => {
        // errors.js
        const unknownCodeErr = new AppError('CODIGO_INEXISTENTE', '   ', { recoverable: false });
        assert.equal(unknownCodeErr.code, ERROR_CODES.UNEXPECTED_ERROR);
        assert.equal(unknownCodeErr.userMessage, ERROR_MESSAGES[ERROR_CODES.UNEXPECTED_ERROR]);
        assert.equal(unknownCodeErr.recoverable, false);

        const withContext = normalizeError(unknownCodeErr, { context: { route: '#/planos' } });
        assert.equal(withContext.context.route, '#/planos');
        assert.equal(normalizeError(unknownCodeErr), unknownCodeErr);

        const ffQuota = { name: 'NS_ERROR_DOM_QUOTA_REACHED' };
        assert.equal(normalizeError(ffQuota).code, ERROR_CODES.STORAGE_WRITE_ERROR);
        assert.equal(normalizeError({ code: 22 }).code, ERROR_CODES.STORAGE_WRITE_ERROR);
        assert.equal(normalizeError({ code: 1014 }).code, ERROR_CODES.STORAGE_WRITE_ERROR);

        const nullProtoErr = Object.create(null);
        nullProtoErr.detail = 'sem-toString';
        assert.equal(normalizeError(nullProtoErr).code, ERROR_CODES.UNEXPECTED_ERROR);
        assert.equal(toUserErrorMessage(nullProtoErr, 'Fallback seguro'), 'Fallback seguro');

        // error-boundary sem container cai para toast; onError quebrado nao derruba
        const toasts = [];
        const ebToast = createErrorBoundary({
            notifyToast: (msg, type) => toasts.push({ msg, type }),
            onError: () => {
                throw new Error('erro no observador');
            }
        });
        assert.equal(ebToast.renderFallback(new Error('sem container')).code, ERROR_CODES.MODULE_LOAD_ERROR);
        ebToast.reportError(new Error('falha reportada'), 'Mensagem customizada');
        assert.equal(toasts[0].msg, 'Mensagem customizada');
        ebToast.dispose();

        const globalNoTarget = installGlobalErrorBoundary({ target: null });
        globalNoTarget.dispose();

        // ui-shared: renderDailyLogList + bindDailyLogInteractions + updateProgressBar + createSafeMediaImage
        const doc = createInteractiveMockDoc();
        const listEl = doc.createElement('ul');
        renderDailyLogList({ listEl, entries: [], emptyMessage: 'Vazio' });
        assert.equal(listEl.children[0].textContent, 'Vazio');

        renderDailyLogList({
            listEl,
            entries: [
                { type: '• Tarefa', text: 'Item 1', completed: false },
                { type: 'o Evento', text: 'Item 2', completed: true }
            ],
            itemClassName: 'daily-log-item'
        });
        assert.equal(listEl.children.length, 2);
        assert.equal(listEl.children[1].className.includes('completed'), true);

        const submitBtn = doc.createElement('button');
        const typeSelect = doc.createElement('select');
        typeSelect.value = '• Tarefa';
        const textInput = doc.createElement('input');
        textInput.value = '   ';
        const uiToasts = [];
        const toggledIndices = [];
        const submitted = [];
        const uiScope = createEventScope();

        bindDailyLogInteractions({
            listEl,
            submitBtn,
            typeSelect,
            textInput,
            scope: uiScope,
            notifyToast: (msg, type) => uiToasts.push({ msg, type }),
            onToggle: (idx) => toggledIndices.push(idx),
            onSubmit: (t, txt) => {
                submitted.push({ t, txt });
                return txt === 'erro'
                    ? { ok: false, error: { userMessage: 'Erro simulado' } }
                    : { ok: true };
            }
        });

        submitBtn.dispatchEvent(new Event('click'));
        assert.equal(uiToasts[0].type, 'info');
        assert.equal(textInput.focused, true);

        textInput.value = 'erro';
        submitBtn.dispatchEvent(new Event('click'));
        assert.equal(uiToasts[1].msg, 'Erro simulado');

        textInput.value = 'Nova nota';
        submitBtn.dispatchEvent(new Event('click'));
        assert.equal(textInput.value, '');
        assert.equal(uiToasts[2].type, 'success');

        const checkboxEl = listEl.children[0].children[0];
        checkboxEl.type = 'checkbox';
        checkboxEl.closest = (sel) => (sel === 'li' ? listEl.children[0] : null);
        const clickEv = new Event('click');
        Object.defineProperty(clickEv, 'target', { value: checkboxEl });
        listEl.dispatchEvent(clickEv);
        assert.deepEqual(toggledIndices, [0]);
        uiScope.dispose();

        const barOnly = doc.createElement('div');
        updateProgressBar({ containerEl: barOnly, barEl: barOnly, percentage: 150 });
        assert.equal(barOnly.style.width, '100%');
        updateProgressBar({ containerEl: barOnly, barEl: barOnly, percentage: 'invalido' });
        assert.equal(barOnly.style.width, '0%');

        const dragImg = createSafeMediaImage({
            src: './assets/img/momentos/momento-1.webp',
            alt: '',
            draggable: false,
            doc
        });
        assert.equal(dragImg.draggable, false);

        // createTabController navegacao por teclado e clique
        const tabContainer = doc.createElement('div');
        const t1 = doc.createElement('button');
        const t2 = doc.createElement('button');
        t1.setAttribute('role', 'tab');
        t2.setAttribute('role', 'tab');
        t1.closest = (sel) => (sel === '[role="tab"]' ? t1 : null);
        t2.closest = (sel) => (sel === '[role="tab"]' ? t2 : null);
        const p1 = doc.createElement('div');
        const p2 = doc.createElement('div');
        const tc = createTabController({
            container: tabContainer,
            tabs: [t1, t2],
            panels: [p1, p2],
            getPanelForTab: (tab) => (tab === t1 ? p1 : p2)
        });
        tc.activate(t1, false);
        const kdRight = new Event('keydown');
        kdRight.key = 'ArrowRight';
        kdRight.preventDefault = () => {};
        Object.defineProperty(kdRight, 'target', { value: t1 });
        tabContainer.dispatchEvent(kdRight);
        assert.equal(t2.getAttribute('aria-selected'), 'true');
        assert.equal(t2.focused, true);

        const clickT1 = new Event('click');
        clickT1.preventDefault = () => {};
        Object.defineProperty(clickT1, 'target', { value: t1 });
        tabContainer.dispatchEvent(clickT1);
        assert.equal(t1.getAttribute('aria-selected'), 'true');
        assert.equal(tc.getTabs().length, 2);
        tc.dispose();

        // lifecycle: cleanup que lanca erro nao bloqueia os demais e onDispose apos abort executa imediatamente
        const lcScope = createEventScope();
        let secondCleanupRan = false;
        lcScope.onDispose(() => {
            throw new Error('cleanup falhou');
        });
        lcScope.onDispose(() => {
            secondCleanupRan = true;
        });
        assert.equal(typeof lcScope.onDispose('nao-funcao'), 'function');
        lcScope.dispose();
        assert.equal(secondCleanupRan, true);
        let immediateAfterDispose = false;
        lcScope.onDispose(() => {
            immediateAfterDispose = true;
        });
        assert.equal(immediateAfterDispose, true);

        // logger fallback e setLevel(null)
        assert.equal(normalizeLogLevel(123), 'silent');
        const fallbackLogs = [];
        const customLogger = createLogger('custom', { sink: { log: (e) => fallbackLogs.push(e) } });
        configureLogger({ level: 'debug' });
        customLogger.info('via fallback log');
        customLogger.setLevel('error');
        assert.equal(customLogger.getLevel(), 'error');
        customLogger.setLevel(null);
        assert.equal(customLogger.getLevel(), 'debug');
        configureLogger({ level: 'silent', sink: null });
        assert.equal(fallbackLogs.length, 1);

        // json-security limites e strings escapadas
        assert.equal(getUtf8ByteLength(null), 0);
        assert.equal(measureJsonNestingDepth('{"a":"\\"[[[[[[[[[\\""}', 2).ok, true);
        assert.equal(measureJsonNestingDepth('}}}', 2).ok, true);
        assert.equal(inspectJsonStructure({ a: { b: { c: 1 } } }, { maxDepth: 2 }).reason, 'depth_exceeded');
        assert.equal(inspectJsonStructure([1, 2, 3, 4], { maxNodes: 3 }).reason, 'nodes_exceeded');
        assert.equal(parseJsonSafe('   ').reason, 'empty');
        assert.equal(parseJsonSafe('{invalido').reason, 'syntax_error');

        // dom-helpers fallbacks
        clearElement(null);
        const legacyEl = {
            firstChild: { id: 1 },
            removeChild() {
                this.firstChild = null;
            }
        };
        clearElement(legacyEl);
        assert.equal(legacyEl.firstChild, null);
        assert.equal(renderEmptyState(null, 'p', 'c', 't'), null);
        renderSafeHtml(null, '<p>x</p>');
        safeResetForm(null);

        // sentence case pt-BR em helpers e formatacao de mes/ano
        assert.equal(capitalizeFirst('  dezembro de 2026 '), 'Dezembro de 2026');
        assert.equal(capitalizeFirst(''), '');
        assert.equal(capitalizeFirst(null), '');
        assert.equal(formatMonthYearLabel(new Date(2026, 11, 14), 'pt-BR'), 'Dezembro de 2026');
    });
});
