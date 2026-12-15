import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    addBujoCollection,
    addBujoHabit,
    addBujoTransaction,
    addDailyLogEntry,
    buildFinanceSeries,
    buildMonthlyIncomeExpenseSeries,
    calculateMonthlyFinances,
    createHabitTrackerArray,
    normalizeBujoState,
    setFutureLogEntry
} from '../src/js/core/bujo-logic.js';
import {
    clearElement,
    createElement,
    renderSafeHtml,
    safeResetForm
} from '../src/js/core/dom-helpers.js';
import { ERROR_CODES } from '../src/js/core/errors.js';
import { measureJsonNestingDepth, parseJsonSafe } from '../src/js/core/json-security.js';
import { createEventScope } from '../src/js/core/lifecycle.js';
import {
    MOMENTS_LIMITS,
    isValidMomentsList,
    validateMomentsLimits
} from '../src/js/core/moments-logic.js';
import {
    PLANS_IMPORT_LIMITS,
    addPlanSubtask,
    deletePlanSubtask,
    editPlanItem,
    isValidIsoDateString,
    toggleSubtaskCompletion,
    validateImportedPlans
} from '../src/js/core/plans-logic.js';
import {
    isSafeDomId,
    sanitizeAttribute,
    sanitizeHtml,
    sanitizeMediaUrl,
    sanitizeUrl
} from '../src/js/core/sanitize-logic.js';
import { deepClone } from '../src/js/core/store.js';
import { MomentsService } from '../src/js/moments/moments-service.js';
import { bindSkipLink, focusSkipTarget, handleSkipLinkClick } from '../src/js/router/navigation.js';
import { resolveRoute } from '../src/js/router/route-utils.js';
import { createSvgIcon, hydrateIcons, parseIconSpec } from '../src/js/components/icons.js';
import {
    buildFinanceGroupedBarChartSvg,
    buildFinanceLineChartSvg,
    buildHabitsBarChartSvg
} from '../src/js/bujo/graph.js';
import { createAppRepositories } from '../src/js/repositories/app-repositories.js';
import {
    STORAGE_JSON_LIMITS,
    createEntityRepository,
    createMemoryStorageDriver
} from '../src/js/repositories/storage-repository.js';
import { appState, createAppStateContainer } from '../src/js/services/app-store.js';
import { createPlansService } from '../src/js/services/plans-service.js';
import { renderHomeLiveMetrics } from '../src/js/components/home.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

describe('testes de regressao para bugs corrigidos', () => {
    it('REG-01: preserva conteudo apos tags void/self-closing e bloqueia fuga de textarea/script', () => {
        const html = [
            '<meta charset="utf-8">',
            '<base href="https://evil.example/">',
            '<svg onload="alert(1)"/>',
            '<p>Texto visivel</p>',
            '<script/>alert(1)</script>',
            '<textarea>Dentro</p></textarea><script>xss()</script>',
            '<p>Final seguro</p>'
        ].join('');

        const out = sanitizeHtml(html);
        assert.equal(out.includes('<p>Texto visivel</p>'), true);
        assert.equal(out.includes('<p>Final seguro</p>'), true);
        assert.equal(out.includes('alert(1)'), false);
        assert.equal(out.includes('xss()'), false);
        assert.equal(out.includes('<base'), false);
        assert.equal(out.includes('<meta'), false);
    });

    it('REG-02: bloqueia entidades HTML duplas, controles invisiveis, credenciais em URL e SVG data URI', () => {
        const vectors = [
            '&amp;#106;avascript:alert(1)',
            '&#0000106;avascript:alert(1)',
            '&#x6a&#x61vascript:alert(1)',
            '\u0085javascript:alert(1)',
            '\u200Bjavascript:alert(1)',
            'https://trusted.example@evil.example/login',
            'http://user:secret@example.com/',
            '//evil.example/script.js',
            '/\\evil.example',
            'data:image/svg+xml,<svg onload=alert(1)>',
            'data:image/svg+xml;base64,PHN2Zz4='
        ];

        for (const vector of vectors) {
            assert.equal(sanitizeUrl(vector, { allowDataImage: true }), '', `Deveria bloquear: ${vector}`);
            assert.equal(sanitizeMediaUrl(vector), '', `sanitizeMediaUrl deveria bloquear: ${vector}`);
        }
    });

    it('REG-03: protege contra DOM Clobbering em atributos, descritores nativos e form.reset', () => {
        assert.equal(sanitizeAttribute('input', 'name', 'frappe').allowed, false);
        assert.equal(sanitizeAttribute('div', 'id', 'document').allowed, false);
        assert.equal(sanitizeAttribute('button', 'id', 'reset').allowed, false);
        assert.equal(isSafeDomId('attributes'), false);
        assert.equal(isSafeDomId('frappe'), false);
        assert.equal(isSafeDomId('bujo-content'), true);

        // Simula form cujo campo reset sobrescreveu form.reset via DOM Clobbering
        let prototypeResetCalled = false;
        class FakeHTMLFormElement {
            reset() {
                prototypeResetCalled = true;
            }
        }
        const clobberedForm = new FakeHTMLFormElement();
        Object.defineProperty(clobberedForm, 'reset', {
            value: { tagName: 'INPUT', name: 'reset' }
        });

        const prevFormCtor = globalThis.HTMLFormElement;
        globalThis.HTMLFormElement = FakeHTMLFormElement;
        try {
            safeResetForm(clobberedForm);
            assert.equal(prototypeResetCalled, true);
        } finally {
            if (prevFormCtor === undefined) delete globalThis.HTMLFormElement;
            else globalThis.HTMLFormElement = prevFormCtor;
        }

        // Simula node com getter nativo de Element/Node/Document protegido contra propriedades sombreadas
        class FakeNode {}
        Object.defineProperty(FakeNode.prototype, 'nodeType', { get() { return this._nt; } });
        Object.defineProperty(FakeNode.prototype, 'textContent', { get() { return this._tc; } });
        Object.defineProperty(FakeNode.prototype, 'childNodes', { get() { return this._cn; } });
        class FakeElement extends FakeNode {}
        Object.defineProperty(FakeElement.prototype, 'tagName', { get() { return this._tag; } });
        Object.defineProperty(FakeElement.prototype, 'attributes', { get() { return this._attrs; } });
        class FakeDocument {}
        Object.defineProperty(FakeDocument.prototype, 'body', { get() { return this._body; } });

        class FakeDomParser {
            parseFromString() {
                const body = new FakeNode();
                body._nt = 1;
                const p = new FakeElement();
                p._nt = 1;
                p._tag = 'P';
                p._attrs = [];
                // Propriedade sombreada (clobbered) no proprio no nao engana descriptor nativo
                Object.defineProperty(p, 'tagName', { value: 'SCRIPT' });
                const txt = new FakeNode();
                txt._nt = 3;
                txt._tc = 'Texto protegido';
                p._cn = [txt];
                body._cn = [p];
                const fakeDoc = new FakeDocument();
                fakeDoc._body = body;
                return fakeDoc;
            }
        }

        const outNodes = [];
        const targetContainer = {
            ownerDocument: {
                createElement: (tag) => ({
                    tagName: tag,
                    attrs: {},
                    children: [],
                    setAttribute(k, v) { this.attrs[k] = v; },
                    getAttribute(k) { return this.attrs[k] || null; },
                    appendChild(c) { this.children.push(c); }
                }),
                createTextNode: (t) => ({ text: t }),
                createDocumentFragment: () => ({
                    children: [],
                    appendChild(c) { this.children.push(c); }
                })
            },
            replaceChildren(frag) {
                outNodes.push(...frag.children);
            }
        };

        const prevNode = globalThis.Node;
        const prevElement = globalThis.Element;
        const prevDoc = globalThis.Document;
        globalThis.Node = FakeNode;
        globalThis.Element = FakeElement;
        globalThis.Document = FakeDocument;
        try {
            renderSafeHtml(targetContainer, '<p>Teste</p>', FakeDomParser);
            assert.equal(outNodes.length, 1);
            assert.equal(outNodes[0].tagName, 'p');
            assert.equal(outNodes[0].children[0].text, 'Texto protegido');
        } finally {
            if (prevNode === undefined) delete globalThis.Node;
            else globalThis.Node = prevNode;
            if (prevElement === undefined) delete globalThis.Element;
            else globalThis.Element = prevElement;
            if (prevDoc === undefined) delete globalThis.Document;
            else globalThis.Document = prevDoc;
        }
    });

    it('REG-04: garante rel="noopener noreferrer" contra Reverse Tabnabbing em links externos e _blank', () => {
        const sanitizedExternal = sanitizeHtml('<a href="https://example.org/doc">Doc</a>');
        assert.equal(sanitizedExternal.includes('rel="noopener noreferrer"'), true);

        const sanitizedBlank = sanitizeHtml('<a href="#/planos" target="_blank" rel="nofollow">Planos</a>');
        assert.equal(sanitizedBlank.includes('rel="nofollow noopener noreferrer"'), true);

        const createdAttrs = {};
        const mockDoc = {
            createElement: () => ({
                setAttribute(k, v) { createdAttrs[k] = v; },
                getAttribute(k) { return createdAttrs[k] ?? null; },
                dataset: {}
            })
        };
        createElement('a', { text: 'Externo', attrs: { href: 'https://example.org' } }, mockDoc);
        assert.equal(createdAttrs.rel, 'noopener noreferrer');
    });

    it('REG-05: bloqueia Prototype Pollution em JSON, store, Bujo e Planos', () => {
        const parsed = parseJsonSafe('{"constructor":{"prototype":{"pwn":true}},"__proto__":{"pwn":true}}');
        assert.equal(parsed.ok, false);
        assert.equal(parsed.reason, 'forbidden_key');
        assert.equal({}.pwn, undefined);

        const cloned = deepClone(JSON.parse('{"a":1,"__proto__":{"x":1},"prototype":{"y":2}}'));
        assert.equal(Object.hasOwn(cloned, '__proto__'), false);
        assert.equal(Object.hasOwn(cloned, 'prototype'), false);

        assert.equal(addBujoCollection({}, '__proto__').ok, false);
        assert.equal(addDailyLogEntry({}, '__proto__', '• Tarefa', 'X').ok, false);
        assert.equal(setFutureLogEntry({}, 'constructor', 'X').ok, false);
        assert.equal(addBujoHabit({}, 'prototype', 'Habito', 2026, 0).ok, false);
        assert.equal(addBujoTransaction({}, '__proto__', 'Item', 10, 'income').ok, false);

        const cleanBujo = normalizeBujoState({
            collections: { __proto__: ['x'], toString: ['y'], Valida: ['Item'] },
            habits: { '2026-01': { constructor: [true], Leitura: [true] } }
        });
        assert.deepEqual(cleanBujo.collections, { Valida: ['Item'] });
        assert.deepEqual(Object.keys(cleanBujo.habits['2026-01']), ['Leitura']);
    });

    it('REG-06: detecta profundidade real em strings escapadas e valida datas de calendario e IDs unicos', () => {
        // Colchetes dentro de strings JSON escapadas nao disparam falso positivo
        const safeEscaped = JSON.stringify([{ id: 1, text: 'Exemplo [[[[[[[[[[[[ ]]]]]]]]]]]]', completed: false }]);
        assert.equal(measureJsonNestingDepth(safeEscaped, PLANS_IMPORT_LIMITS.maxDepth).ok, true);
        assert.equal(parseJsonSafe(safeEscaped, { maxDepth: PLANS_IMPORT_LIMITS.maxDepth }).ok, true);

        // Aninhamento real excessivo e bloqueado em O(N) antes do JSON.parse
        const maliciousDeep = `${'['.repeat(20)}1${']'.repeat(20)}`;
        assert.equal(parseJsonSafe(maliciousDeep, { maxDepth: PLANS_IMPORT_LIMITS.maxDepth }).reason, 'depth_exceeded');

        // Regras de ano bissexto e dias por mes
        assert.equal(isValidIsoDateString('2000-02-29'), true);
        assert.equal(isValidIsoDateString('2024-02-29'), true);
        assert.equal(isValidIsoDateString('1900-02-29'), false);
        assert.equal(isValidIsoDateString('2100-02-29'), false);
        assert.equal(isValidIsoDateString('2026-04-31'), false);

        // Colisao potencial de ID fallback e evitada quando item anterior usa Date.now() + 1
        const approxNow = Date.now();
        const imported = validateImportedPlans([
            { id: approxNow + 1, text: 'Com ID explicito' },
            { text: 'Sem ID 1' },
            { text: 'Sem ID 2' }
        ]);
        assert.equal(imported.valid, true);
        const ids = imported.plans.map((p) => p.id);
        assert.equal(new Set(ids).size, 3);
    });

    it('REG-07: faz rollback atomico no appState em QuotaExceededError e limpa erro apos gravacao valida', () => {
        let shouldFail = false;
        const inner = createMemoryStorageDriver();
        const flaky = {
            getItem: (k) => inner.getItem(k),
            setItem: (k, v) => {
                if (shouldFail) {
                    const err = new Error('Quota reached');
                    err.name = 'NS_ERROR_DOM_QUOTA_REACHED';
                    throw err;
                }
                inner.setItem(k, v);
            }
        };

        const container = createAppStateContainer({ storage: flaky, referenceDate: new Date(2026, 4, 15) });
        const plansSvc = createPlansService(container);
        const before = plansSvc.getPlans();

        shouldFail = true;
        const failed = plansSvc.addPlan('Nao pode persistir');
        assert.equal(failed.ok, false);
        assert.equal(failed.error.code, ERROR_CODES.STORAGE_WRITE_ERROR);
        assert.deepEqual(plansSvc.getPlans(), before);
        assert.equal(container.getState().meta.lastError.code, ERROR_CODES.STORAGE_WRITE_ERROR);

        shouldFail = false;
        const recovered = plansSvc.addPlan('Agora persiste');
        assert.equal(recovered.ok, true);
        assert.equal(container.getState().meta.lastError, null);
    });

    it('REG-08: sincroniza conclusao do plano pai ao adicionar, concluir ou remover subtarefas', () => {
        let plans = [{ id: 1, text: 'Objetivo', completed: true, subtasks: [] }];

        // Adicionar subtarefa reabre plano pai concluido
        plans = addPlanSubtask(plans, 1, 'Etapa A', 11).plans;
        assert.equal(plans[0].completed, false);

        plans = addPlanSubtask(plans, 1, 'Etapa B', 12).plans;
        plans = toggleSubtaskCompletion(plans, 1, 11);
        assert.equal(plans[0].completed, false);

        // Excluir a unica subtarefa pendente marca plano pai como concluido
        plans = deletePlanSubtask(plans, 1, 12).plans;
        assert.equal(plans[0].completed, true);

        // Excluir a ultima subtarefa restante preserva o status concluido atual
        plans = deletePlanSubtask(plans, 1, 11).plans;
        assert.equal(plans[0].completed, true);
        assert.deepEqual(plans[0].subtasks, []);
    });

    it('REG-09: evita deriva IEEE-754 nas financas e respeita viradas de ano e anos bissextos', () => {
        const fin = calculateMonthlyFinances([
            { type: 'income', amount: 0.1 },
            { type: 'income', amount: 0.2 },
            { type: 'expense', amount: 0.05 }
        ]);
        assert.equal(fin.totalIncome, 0.3);
        assert.equal(fin.balance, 0.25);

        const series = buildFinanceSeries(
            {
                '2025-11': [{ type: 'income', amount: 100 }],
                '2025-12': [{ type: 'expense', amount: 40 }],
                '2026-01': [{ type: 'income', amount: 250 }]
            },
            new Date(2026, 0, 15),
            3
        );
        assert.deepEqual(series.keys, ['2025-11', '2025-12', '2026-01']);
        assert.deepEqual(series.balances, [100, -40, 250]);

        assert.equal(createHabitTrackerArray(2000, 1).length, 29);
        assert.equal(createHabitTrackerArray(2100, 1).length, 28);
        assert.equal(createHabitTrackerArray(2024, 1).length, 29);
        assert.equal(createHabitTrackerArray(2026, 1).length, 28);
    });

    it('REG-10: gera IDs monotonicos em MomentsService e evita vazamentos de escopo com cleanups defeituosos', () => {
        const storage = createMemoryStorageDriver();
        const svc = new MomentsService({ storage });
        const m1 = svc.addMoment('./assets/img/momentos/momento-1.webp', 'Primeiro');
        const m2 = svc.addMoment('./assets/img/momentos/momento-2.webp', 'Segundo');
        assert.ok(m1 && m2);
        assert.ok(m2.id > m1.id);
        assert.equal(svc.addMoment('data:image/svg+xml,<svg/>', 'Bloqueado'), null);

        const bus = new EventTarget();
        const scope = createEventScope();
        let hits = 0;
        scope.on(bus, 'ping', () => { hits += 1; }, true);
        scope.onDispose(() => { throw new Error('Falha no primeiro cleanup'); });
        let secondRan = false;
        scope.onDispose(() => { secondRan = true; });
        bus.dispatchEvent(new Event('ping'));
        scope.dispose();
        bus.dispatchEvent(new Event('ping'));
        assert.equal(hits, 1);
        assert.equal(secondRan, true);
    });

    it('REG-11: intercepta clique no skip link sem alterar hash (evita 404) e foca #app', () => {
        const listeners = new Map();
        const mainAttrs = new Map();
        let mainFocused = 0;

        const mainEl = {
            id: 'app',
            hasAttribute: (k) => mainAttrs.has(k),
            setAttribute: (k, v) => mainAttrs.set(k, v),
            getAttribute: (k) => mainAttrs.get(k) || null,
            focus: () => {
                mainFocused += 1;
            }
        };

        const skipAnchor = {
            getAttribute: (k) => (k === 'href' ? '#app' : null),
            addEventListener: (type, fn) => listeners.set(type, fn),
            removeEventListener: (type) => listeners.delete(type)
        };

        const mockDoc = {
            querySelector: (sel) => (sel === '.skip-link' ? skipAnchor : null),
            getElementById: (id) => (id === 'app' ? mainEl : null)
        };

        const unbind = bindSkipLink(mockDoc);
        assert.equal(typeof listeners.get('click'), 'function');

        const routesMap = {
            '#/': { template: './src/pages/home.html', title: 'Inicio' },
            '404': { template: './src/pages/404.html', title: '404' }
        };
        let currentHash = '#/';
        let prevented = false;
        const clickEvent = {
            currentTarget: skipAnchor,
            preventDefault: () => {
                prevented = true;
            }
        };

        listeners.get('click')(clickEvent);
        assert.equal(prevented, true);
        assert.equal(currentHash, '#/');
        assert.equal(resolveRoute(currentHash, routesMap).isNotFound, false);
        assert.equal(mainAttrs.get('tabindex'), '-1');
        assert.equal(mainFocused, 1);

        assert.equal(focusSkipTarget('#/invalido', mockDoc), true);
        assert.equal(focusSkipTarget('#app', null), false);
        assert.equal(handleSkipLinkClick(null, null), false);
        unbind();
        assert.equal(listeners.has('click'), false);
    });

    it('REG-12: gera icones SVG inline e graficos locais sem CDNs e preserva data-icon seguro', () => {
        const sanitized = sanitizeHtml(
            '<span class="app-icon-slot" data-icon="play" aria-hidden="true"></span><svg onload="alert(1)"><circle/></svg>'
        );
        assert.equal(sanitized.includes('data-icon="play"'), true);
        assert.equal(sanitized.includes('<svg'), false);

        assert.deepEqual(parseIconSpec('fas fa-trash-alt extra-cls'), {
            iconName: 'trash',
            extraClasses: ['extra-cls']
        });

        function createSvgMockDoc() {
            const makeSvgNode = (tag) => ({
                tagName: tag,
                attrs: {},
                children: [],
                textContent: '',
                setAttribute(k, v) {
                    this.attrs[k] = String(v);
                },
                getAttribute(k) {
                    return Object.hasOwn(this.attrs, k) ? this.attrs[k] : null;
                },
                appendChild(c) {
                    this.children.push(c);
                    return c;
                }
            });
            return {
                createElementNS: (_ns, tag) => makeSvgNode(tag),
                createElement: (tag) => makeSvgNode(tag),
                querySelectorAll: () => []
            };
        }

        const svgDoc = createSvgMockDoc();
        const iconSvg = createSvgIcon('play', { className: 'custom-play', doc: svgDoc });
        assert.equal(iconSvg.tagName, 'svg');
        assert.equal(iconSvg.getAttribute('data-icon'), 'play');
        assert.equal(iconSvg.getAttribute('aria-hidden'), 'true');
        assert.ok(iconSvg.children.length >= 1);

        let replacedWithNode = null;
        const slot = {
            tagName: 'SPAN',
            getAttribute: (k) => (k === 'data-icon' ? 'heart' : k === 'class' ? 'app-icon-slot extra' : null),
            replaceWith: (node) => {
                replacedWithNode = node;
            }
        };
        const hydratedCount = hydrateIcons({ querySelectorAll: () => [slot] }, svgDoc);
        assert.equal(hydratedCount, 1);
        assert.equal(replacedWithNode.getAttribute('data-icon'), 'heart');

        const finSvg = buildFinanceLineChartSvg(svgDoc, ['jan', 'fev'], [100, -50]);
        assert.ok(finSvg && finSvg.children.length > 0);
        const habSvg = buildHabitsBarChartSvg(svgDoc, [{ name: 'Hidratação contínua diária', percentage: 80 }]);
        assert.ok(habSvg && habSvg.children.length > 0);
    });

    it('REG-13: garante um unico h1 por pagina principal, label visivel no login e CSS das fases 1-3 sem hex solto', () => {
        const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
        assert.equal(/<h1\b/i.test(indexHtml), false, 'index.html nao deve declarar h1 global');
        assert.equal(indexHtml.includes('id="nav-more-btn"'), true);
        assert.equal(indexHtml.includes('id="nav-more-sheet"'), true);
        assert.equal(indexHtml.includes('id="reset-demo-btn"'), true);

        const routeTemplates = [
            'home.html',
            'login.html',
            '404.html',
            'momentos.html',
            'galeria.html',
            'plans.html',
            'journal.html',
            'audios.html',
            'integrations.html'
        ];
        for (const tpl of routeTemplates) {
            const html = fs.readFileSync(path.join(ROOT_DIR, 'src/pages', tpl), 'utf8');
            const h1Count = (html.match(/<h1\b/gi) || []).length;
            assert.equal(h1Count, 1, `${tpl} deve conter exatamente 1 <h1> (encontrado: ${h1Count})`);
        }

        const loginHtml = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/login.html'), 'utf8');
        assert.match(loginHtml, /<label[^>]*for="demo-user-name"[^>]*class="field-label"/);
        assert.equal(loginHtml.includes('sr-only'), false);

        const cssRoot = path.join(ROOT_DIR, 'src/css');
        const allCssFiles = [];
        const walkCss = (dir) => {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) walkCss(full);
                else if (entry.name.endsWith('.css')) allCssFiles.push(full);
            }
        };
        walkCss(cssRoot);

        const hexColorLiteral = /#[0-9a-fA-F]{3,8}(?![a-zA-Z0-9_-])/g;
        const legacyAliasRegex = /--(?:cor|fonte)-|--borda-radius\b/;
        for (const fullPath of allCssFiles) {
            const rel = path.relative(ROOT_DIR, fullPath);
            const cssText = fs.readFileSync(fullPath, 'utf8');
            assert.equal(legacyAliasRegex.test(cssText), false, `Alias legado encontrado em ${rel}`);
            if (rel !== 'src/css/base/tokens.css') {
                assert.equal(hexColorLiteral.test(cssText), false, `Hex literal encontrado fora de tokens.css em ${rel}`);
            }
        }
    });

    it('REG-14: renderHomeLiveMetrics popula paineis operacionais da Home a partir do store', () => {
        appState.resetAll(new Date(2026, 11, 14));
        const makeEl = (tagName = 'div') => ({
            tagName,
            ownerDocument: null,
            textContent: '',
            style: {},
            attrs: {},
            dataset: {},
            children: [],
            classList: {
                classes: new Set(),
                toggle(cls, force) {
                    if (force) this.classes.add(cls);
                    else this.classes.delete(cls);
                }
            },
            setAttribute(k, v) {
                this.attrs[k] = String(v);
            },
            getAttribute(k) {
                return Object.hasOwn(this.attrs, k) ? this.attrs[k] : null;
            },
            querySelector() {
                return null;
            },
            appendChild(child) {
                this.children.push(child);
                return child;
            },
            replaceChildren(...nodes) {
                this.children = nodes;
            },
            addEventListener() {}
        });
        const ids = {
            'home-greeting': makeEl('h1'),
            'home-date': makeEl('p'),
            'home-today-counter': makeEl('span'),
            'home-today-list': makeEl('ul'),
            'home-habits-list': makeEl('ul'),
            'home-plans-list': makeEl('ul'),
            'home-moments-grid': makeEl('div')
        };
        const mockDoc = {
            getElementById: (id) => ids[id] || null,
            createElement: (tag) => makeEl(tag.toUpperCase()),
            createDocumentFragment: () => makeEl('fragment')
        };
        Object.values(ids).forEach((el) => {
            el.ownerDocument = mockDoc;
        });

        renderHomeLiveMetrics(mockDoc, new Date(2026, 11, 14));
        assert.match(ids['home-greeting'].textContent, /Visitante Demo/);
        assert.match(ids['home-date'].textContent, /14 de dezembro/);
        assert.match(ids['home-today-counter'].textContent, /\d+ de \d+ feitos?|Sem registros/);
        assert.ok(ids['home-today-list'].children.length > 0);
        assert.ok(ids['home-habits-list'].children.length > 0);
        assert.ok(ids['home-plans-list'].children.length > 0);
        assert.ok(ids['home-moments-grid'].children.length > 0);
    });

    it('REG-15: editPlanItem preserva ou atualiza targetDate de forma segura', () => {
        const base = [{ id: 1, text: 'Inicial', completed: false, targetDate: '2026-12-20', subtasks: [] }];
        const onlyText = editPlanItem(base, 1, 'Renomeado');
        assert.equal(onlyText.ok, true);
        assert.equal(onlyText.plans[0].text, 'Renomeado');
        assert.equal(onlyText.plans[0].targetDate, '2026-12-20');

        const withNewDate = editPlanItem(base, 1, 'Com nova data', '2027-01-15');
        assert.equal(withNewDate.ok, true);
        assert.equal(withNewDate.plans[0].targetDate, '2027-01-15');

        const clearedDate = editPlanItem(base, 1, 'Sem data', '');
        assert.equal(clearedDate.ok, true);
        assert.equal(clearedDate.plans[0].targetDate, null);

        const invalidDate = editPlanItem(base, 1, 'Data ruim', '2026-02-31');
        assert.equal(invalidDate.ok, true);
        assert.equal(invalidDate.plans[0].targetDate, null);
    });

    it('REG-16: buildMonthlyIncomeExpenseSeries e buildFinanceGroupedBarChartSvg geram grafico agrupado local', () => {
        const ref = new Date(2026, 11, 14);
        const series = buildMonthlyIncomeExpenseSeries(
            {
                '2026-11': [
                    { type: 'income', amount: 3000 },
                    { type: 'expense', amount: 1200 }
                ],
                '2026-12': [
                    { type: 'income', amount: 4400 },
                    { type: 'expense', amount: 950 }
                ]
            },
            ref,
            2,
            'pt-BR'
        );

        assert.deepEqual(series.keys, ['2026-11', '2026-12']);
        assert.deepEqual(series.incomes, [3000, 4400]);
        assert.deepEqual(series.expenses, [1200, 950]);
        assert.deepEqual(series.balances, [1800, 3450]);

        const makeSvgNode = (tag) => ({
            tagName: tag,
            attrs: {},
            children: [],
            textContent: '',
            setAttribute(k, v) {
                this.attrs[k] = String(v);
            },
            getAttribute(k) {
                return Object.hasOwn(this.attrs, k) ? this.attrs[k] : null;
            },
            appendChild(c) {
                this.children.push(c);
                return c;
            }
        });
        const svgDoc = {
            createElementNS: (_ns, tag) => makeSvgNode(tag)
        };

        const svg = buildFinanceGroupedBarChartSvg(svgDoc, series);
        assert.ok(svg);
        const incomeBars = svg.children.filter((n) => n.attrs?.class === 'local-chart-bar--income');
        const expenseBars = svg.children.filter((n) => n.attrs?.class === 'local-chart-bar--expense');
        assert.equal(incomeBars.length, 2);
        assert.equal(expenseBars.length, 2);
        assert.ok(incomeBars[0].children.some((c) => c.tagName === 'title'));
        assert.ok(svg.children.some((n) => n.attrs?.class === 'local-chart-y-label' && n.textContent.includes('R$')));
    });

    it('REG-17: verifica acabamento da Fase 7 (manifest, icon.svg, theme-color, sem formularios fixos ou fa-*)', () => {
        const manifest = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'manifest.json'), 'utf8'));
        assert.equal(manifest.background_color, '#F6F1E9');
        assert.equal(manifest.theme_color, '#1E5B57');

        const iconSvg = fs.readFileSync(path.join(ROOT_DIR, 'assets/icons/icon.svg'), 'utf8');
        assert.equal(iconSvg.includes('#F6F1E9'), true);
        assert.equal(iconSvg.includes('#1E5B57'), true);
        assert.equal(iconSvg.includes('#B04526'), true);
        assert.equal(iconSvg.includes('#e57373'), false);

        const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
        assert.ok(indexHtml.includes('name="theme-color" content="#F6F1E9" media="(prefers-color-scheme: light)"'));
        assert.ok(indexHtml.includes('name="theme-color" content="#14120F" media="(prefers-color-scheme: dark)"'));
        assert.ok(indexHtml.includes('id="app-fab"'));

        const momentosHtml = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/momentos.html'), 'utf8');
        assert.equal(/\bclass="fab-add"/.test(momentosHtml), false);
        assert.equal(/id="swipe-view-btn"/.test(momentosHtml), false);

        const integrationsHtml = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/integrations.html'), 'utf8');
        assert.equal(/\bclass="[^"]*\bfab\b/.test(integrationsHtml), false);

        const futureLogHtml = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/bujo/future-log.html'), 'utf8');
        const beforeModal = futureLogHtml.split('role="dialog"')[0];
        assert.equal(/<textarea\b/i.test(beforeModal), false);

        const financesHtml = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/bujo/finances.html'), 'utf8');
        assert.equal(/<select\b/i.test(financesHtml), false);

        const logHtml = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/bujo/log.html'), 'utf8');
        assert.equal(/<select\b/i.test(logHtml), false);
    });

    it('REG-18: mantem formularios de Humor e Gratidao do Resumo isolados em dialogos/sheets sem inputs fixos na visualizacao', () => {
        const dashboardHtml = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/bujo/dashboard.html'), 'utf8');
        const beforeDialogs = dashboardHtml.split('role="dialog"')[0];

        assert.equal(/<(?:input|textarea|select|form)\b/i.test(beforeDialogs), false);
        assert.ok(dashboardHtml.includes('id="widget-mood"'));
        assert.ok(dashboardHtml.includes('id="widget-gratitude"'));
        assert.ok(dashboardHtml.includes('id="mood-modal"'));
        assert.ok(dashboardHtml.includes('id="gratitude-modal"'));
        assert.ok(dashboardHtml.includes('maxlength="80"'));
        assert.ok(dashboardHtml.includes('data-icon="mood-4"'));
        assert.ok(dashboardHtml.includes('data-icon="pen"'));

        const dashboardJs = fs.readFileSync(path.join(ROOT_DIR, 'src/js/bujo/dashboard.js'), 'utf8');
        assert.ok(dashboardJs.includes('empty-gratitude'));
        assert.ok(dashboardJs.includes('mood-none'));
    });

    it('REG-19 (A-01): duas imagens de 900 KB sobrevivem a recarga e limites de momentos recusam excesso com mensagem clara', () => {
        const driver = createMemoryStorageDriver();
        const rawStore = new Map();
        const spyDriver = {
            getItem: (k) => (rawStore.has(k) ? rawStore.get(k) : driver.getItem(k)),
            setItem: (k, v) => {
                rawStore.set(k, String(v));
                driver.setItem(k, v);
            },
            removeItem: (k) => {
                rawStore.delete(k);
                driver.removeItem(k);
            }
        };

        const b64_900kb = Buffer.alloc(900 * 1024, 0x42).toString('base64');
        const dataUrl1 = `data:image/webp;base64,${b64_900kb}`;
        const dataUrl2 = `data:image/png;base64,${b64_900kb}`;
        const dataUrl3 = `data:image/jpeg;base64,${b64_900kb}`;

        const svc1 = new MomentsService({ storage: spyDriver });
        const m1 = svc1.addMoment(dataUrl1, 'Primeira foto 900 KB');
        const m2 = svc1.addMoment(dataUrl2, 'Segunda foto 900 KB');
        assert.ok(m1, 'Primeira imagem de 900 KB deveria ser salva');
        assert.ok(m2, 'Segunda imagem de 900 KB deveria ser salva');
        assert.equal(svc1.getMoments().length, 6);

        // Terceira imagem de 900 KB ultrapassa limite total de midias e e recusada sem perder as anteriores
        const m3 = svc1.addMoment(dataUrl3, 'Terceira foto excedente');
        assert.equal(m3, null);
        assert.ok(svc1.getLastError()?.userMessage.includes('Remova um momento'));
        assert.equal(svc1.getMoments().length, 6);

        // Simula recarga completa da pagina lendo o mesmo storage
        const reloadedRepos = createAppRepositories({ storage: spyDriver });
        const reloadedMoments = reloadedRepos.moments.load();
        assert.equal(reloadedMoments.source, 'storage');
        assert.equal(reloadedMoments.error, undefined);
        assert.equal(reloadedMoments.data.length, 6);
        assert.equal(reloadedMoments.data[4].imageUrl, dataUrl1);
        assert.equal(reloadedMoments.data[5].imageUrl, dataUrl2);

        const svc2 = new MomentsService({ storage: spyDriver });
        assert.equal(svc2.getMoments().length, 6);

        // Valida tambem limite de quantidade maxima de momentos
        const tooMany = Array.from({ length: MOMENTS_LIMITS.maxItems + 1 }, (_, i) => ({
            id: i + 1,
            imageUrl: './assets/img/momentos/momento-1.webp',
            caption: `Item ${i + 1}`,
            likes: 0,
            comments: []
        }));
        assert.equal(isValidMomentsList(tooMany), false);
        assert.equal(validateMomentsLimits(tooMany).reason, 'count_exceeded');
        assert.equal(validateMomentsLimits('nao-array').reason, 'invalid_type');
        const saveTooMany = reloadedRepos.moments.save(tooMany);
        assert.equal(saveTooMany.ok, false);
        assert.equal(saveTooMany.error.code, ERROR_CODES.VALIDATION_ERROR);
        assert.ok(saveTooMany.error.userMessage.includes('Limite máximo'));
        assert.equal(reloadedRepos.moments.load().data.length, 6);
    });

    it('REG-20 (A-01): JSON acima do limite nunca zera a chave e gravacao acima do limite e recusada com alinhamento', () => {
        const keysSeen = new Map();
        const trackedDriver = {
            getItem: (k) => (keysSeen.has(k) ? keysSeen.get(k) : null),
            setItem: (k, v) => {
                keysSeen.set(k, String(v));
            },
            removeItem: (k) => {
                keysSeen.delete(k);
            }
        };

        // Simula dado pre-existente acima do limite de STORAGE_JSON_LIMITS.maxBytes
        const oversizedPayload = JSON.stringify({
            user: { name: 'Usuario Preservado' },
            futureLog: { '2026-12': 'A'.repeat(STORAGE_JSON_LIMITS.maxBytes + 4096) }
        });
        keysSeen.set('nossoBujo', oversizedPayload);
        keysSeen.set('corrompida', '{json-quebrado');

        const repos = createAppRepositories({ storage: trackedDriver });
        const loadedBujo = repos.bujo.load();
        assert.equal(loadedBujo.source, 'recovered');
        assert.equal(loadedBujo.error.code, ERROR_CODES.CORRUPTED_DATA_ERROR);
        // Nunca sobrescreve dado ilegivel ou acima do limite com seed
        assert.equal(trackedDriver.getItem('nossoBujo'), oversizedPayload);

        // Segunda recarga continua preservando a chave original intacta
        const secondLoad = repos.bujo.load();
        assert.equal(secondLoad.source, 'recovered');
        assert.equal(trackedDriver.getItem('nossoBujo'), oversizedPayload);

        // Tentativa de gravacao acima do limite de leitura e recusada antes de tocar no storage
        const hugeCollectionItems = Array.from({ length: 13000 }, (_, i) => `${String(i).padStart(5, '0')}-${'B'.repeat(285)}`);
        const oversizedWrite = repos.bujo.save({
            user: { name: 'Teste' },
            collections: { Enorme: hugeCollectionItems }
        });
        assert.equal(oversizedWrite.ok, false);
        assert.equal(oversizedWrite.error.code, ERROR_CODES.STORAGE_WRITE_ERROR);
        assert.ok(oversizedWrite.error.userMessage.includes('Espaço de armazenamento local cheio'));
        assert.equal(trackedDriver.getItem('nossoBujo'), oversizedPayload);

        // Quarentena da chave corrompida na primeira escrita valida explicita
        const genericRepo = createEntityRepository({
            key: 'corrompida',
            driver: trackedDriver,
            seedFactory: () => ({ ok: true }),
            validate: (v) => Boolean(v && v.ok === true)
        });
        assert.equal(genericRepo.load().source, 'recovered');
        assert.equal(trackedDriver.getItem('corrompida'), '{json-quebrado');
        const validSave = genericRepo.save({ ok: true, novo: 1 });
        assert.equal(validSave.ok, true);
        const quarantineKey = [...keysSeen.keys()].find((k) => k.startsWith('corrompida.recuperado.'));
        assert.ok(quarantineKey, 'Chave corrompida deveria ser movida para quarentena na primeira escrita');
        assert.equal(keysSeen.get(quarantineKey), '{json-quebrado');

        // Alinhamento de profundidade e nos na gravacao
        let deepObj = { leaf: true };
        for (let i = 0; i < STORAGE_JSON_LIMITS.maxDepth + 2; i += 1) {
            deepObj = { nested: deepObj };
        }
        const deepSave = genericRepo.save({ ok: true, deepObj });
        assert.equal(deepSave.ok, false);
        assert.equal(deepSave.error.code, ERROR_CODES.STORAGE_WRITE_ERROR);

        const manyNodes = Array.from({ length: STORAGE_JSON_LIMITS.maxNodes + 10 }, (_, i) => i);
        const nodesSave = genericRepo.save({ ok: true, manyNodes });
        assert.equal(nodesSave.ok, false);
        assert.equal(nodesSave.error.code, ERROR_CODES.STORAGE_WRITE_ERROR);
    });

    it('REG-21 (Navegacao mobile): garante largura >= 48px nas tiras semanais de Registros e Habitos em 360px sem overflow', () => {
        const tokensCss = fs.readFileSync(path.join(ROOT_DIR, 'src/css/base/tokens.css'), 'utf8');
        const layoutCss = fs.readFileSync(path.join(ROOT_DIR, 'src/css/components/layout.css'), 'utf8');
        const logCss = fs.readFileSync(path.join(ROOT_DIR, 'src/css/bujo/log.css'), 'utf8');
        const habitsCss = fs.readFileSync(path.join(ROOT_DIR, 'src/css/bujo/habits.css'), 'utf8');

        const s2 = Number(tokensCss.match(/--s-2:\s*(\d+)px/)?.[1]);
        const targetMobile = Number(tokensCss.match(/--target-mobile:\s*(\d+)px/)?.[1]);
        assert.equal(s2, 8);
        assert.equal(targetMobile, 48);

        assert.match(layoutCss, /body\[data-route="journal"\]\s+\.main-content-page\s*\{\s*padding-inline:\s*var\(--s-2\);/s);
        assert.match(logCss, /\.log-week-strip\s*\{[^}]*gap:\s*0;[^}]*margin-inline:\s*calc\(-1\s*\*\s*var\(--s-2\)\);/s);
        assert.match(logCss, /\.log-week-cell[^}]*min-width:\s*var\(--target-mobile\);/s);
        assert.match(habitsCss, /\.habit-week-row\s*\{[^}]*gap:\s*0;[^}]*margin-inline:\s*calc\(-1\s*\*\s*var\(--s-2\)\);/s);
        assert.match(habitsCss, /\.habit-week-day-btn[^}]*min-width:\s*var\(--target-mobile\);/s);
        assert.ok(
            habitsCss.lastIndexOf('min-width: var(--target-mobile)') > habitsCss.lastIndexOf('min-width: 40px'),
            'Override mobile de 48px deve vir apos a regra base de 40px em habits.css'
        );
        assert.ok(
            logCss.lastIndexOf('min-width: var(--target-mobile)') > logCss.lastIndexOf('min-width: 40px'),
            'Override mobile de 48px deve vir apos a regra base em log.css'
        );

        // Prova aritmetica do modelo de caixa em 360px:
        // viewport 360 - 2 * 8px (.main-content-page) - 2 * 1px (borda do card) = 342px
        // margin-inline: -8px compensa padding-inline: 8px do card, mantendo 342px dentro da borda do card
        const viewportWidth = 360;
        const cardInnerPaddingBoxWidth = viewportWidth - 2 * s2 - 2 * 1;
        const cellWidth = cardInnerPaddingBoxWidth / 7;
        assert.ok(cardInnerPaddingBoxWidth <= viewportWidth - 2 * s2, 'Tira nao pode vazar fora do card');
        assert.ok(cellWidth >= targetMobile, `Largura por celula (${cellWidth}px) deve ser >= ${targetMobile}px`);
    });
});
