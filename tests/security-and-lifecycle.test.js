import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    buildSafeLinkRel,
    escapeHtml,
    isExternalUrl,
    isSafeDomId,
    sanitizeAttribute,
    sanitizeHtml,
    sanitizeUrl
} from '../src/js/core/sanitize-logic.js';
import {
    clearElement,
    createElement,
    renderEmptyState,
    renderSafeHtml,
    safeResetForm
} from '../src/js/core/dom-helpers.js';
import { addBujoCollection, addBujoHabit, normalizeBujoState } from '../src/js/core/bujo-logic.js';
import { sanitizeMomentRecord } from '../src/js/core/moments-logic.js';
import { deepClone } from '../src/js/core/store.js';
import { normalizeHashPath } from '../src/js/router/route-utils.js';
import {
    DEFAULT_LOG_LEVEL,
    configureLogger,
    createLogger,
    getLogLevel
} from '../src/js/core/logger.js';
import { createEventScope } from '../src/js/core/lifecycle.js';
import { MomentsService } from '../src/js/moments/moments-service.js';
import { isValidBujoView } from '../src/js/components/journal.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

function collectFilesByExtension(dir, extensions, results = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            collectFilesByExtension(full, extensions, results);
        } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
            results.push(full);
        }
    }
    return results;
}

function createMemoryStorage() {
    const store = new Map();
    return {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: (key) => store.delete(key)
    };
}

function createMockDocument() {
    class MockNode {
        constructor(nodeType) {
            this.nodeType = nodeType;
            this.childNodes = [];
            this.parentNode = null;
        }
        get firstChild() {
            return this.childNodes[0] || null;
        }
        appendChild(child) {
            if (child.nodeType === 11) {
                const moved = [...child.childNodes];
                child.childNodes = [];
                for (const item of moved) {
                    item.parentNode = this;
                    this.childNodes.push(item);
                }
                return child;
            }
            child.parentNode = this;
            this.childNodes.push(child);
            return child;
        }
        removeChild(child) {
            this.childNodes = this.childNodes.filter((n) => n !== child);
            child.parentNode = null;
            return child;
        }
        replaceChildren(...nodes) {
            this.childNodes = [];
            for (const node of nodes) {
                this.appendChild(node);
            }
        }
    }

    class MockElement extends MockNode {
        constructor(tagName) {
            super(1);
            this.tagName = tagName.toUpperCase();
            this.attributesMap = new Map();
            this.dataset = {};
            this.ownerDocument = doc;
            this._textContent = '';
        }
        set className(val) {
            this.attributesMap.set('class', String(val));
        }
        get className() {
            return this.attributesMap.get('class') || '';
        }
        set textContent(val) {
            this._textContent = String(val);
            this.childNodes = [];
        }
        get textContent() {
            if (this.childNodes.length === 0) return this._textContent;
            return this.childNodes.map((c) => c.textContent).join('');
        }
        setAttribute(name, value) {
            this.attributesMap.set(String(name).toLowerCase(), String(value));
        }
        getAttribute(name) {
            const key = String(name).toLowerCase();
            return this.attributesMap.has(key) ? this.attributesMap.get(key) : null;
        }
        hasAttribute(name) {
            return this.attributesMap.has(String(name).toLowerCase());
        }
    }

    const doc = {
        createElement: (tagName) => new MockElement(tagName),
        createTextNode: (text) => {
            const node = new MockNode(3);
            node.textContent = String(text);
            return node;
        },
        createDocumentFragment: () => new MockNode(11)
    };

    return doc;
}

describe('sanitizacao e construcao segura de DOM', () => {
    it('escapa caracteres perigosos em escapeHtml', () => {
        assert.equal(escapeHtml(null), '');
        assert.equal(escapeHtml(undefined), '');
        assert.equal(escapeHtml(42), '42');
        assert.equal(
            escapeHtml('<script>alert("xss" & `1`)</script>'),
            '&lt;script&gt;alert(&quot;xss&quot; &amp; &#96;1&#96;)&lt;/script&gt;'
        );
        assert.equal(escapeHtml("'single'"), '&#39;single&#39;');
    });

    it('bloqueia esquemas e URLs maliciosas em sanitizeUrl', () => {
        const malicious = [
            '',
            '   ',
            null,
            undefined,
            'javascript:alert(1)',
            'JAVASCRIPT:alert(1)',
            '  java\tscript:alert(1)',
            '&#106;&#97;vascript:alert(1)',
            '&#x6a;avascript:alert(1)',
            'java&#x0a;script:alert(1)',
            'vbscript:msgbox(1)',
            'data:text/html,<script>alert(1)</script>',
            'data:image/svg+xml,<svg onload=alert(1)>',
            'data:image/svg+xml;base64,PHN2Zz4=',
            '//evil.example.com/payload.js',
            '/\\evil.example.com',
            'file:///etc/passwd',
            'blob:https://example.com/123',
            'filesystem:https://example.com/temp',
            'https://trusted.com@evil.example/login',
            'http://user:pass@example.com',
            'https:evil.example',
            'https://',
            '&amp;#106;avascript:alert(1)',
            '\u0085javascript:alert(1)',
            '\u200Bjavascript:alert(1)',
            'java%0ascript:alert(1)',
            `https://example.com/${'a'.repeat(2100)}`
        ];

        for (const url of malicious) {
            assert.equal(sanitizeUrl(url, { allowDataImage: true }), '', `URL deveria ser bloqueada: ${String(url)}`);
        }

        assert.equal(sanitizeUrl('./assets/img/momentos/momento-1.webp'), './assets/img/momentos/momento-1.webp');
        assert.equal(sanitizeUrl('#/journal'), '#/journal');
        assert.equal(sanitizeUrl('https://example.com/recurso'), 'https://example.com/recurso');
        assert.equal(
            sanitizeUrl('data:image/png;base64,iVBORw0KGgo=', { allowDataImage: true }),
            'data:image/png;base64,iVBORw0KGgo='
        );
        assert.equal(
            sanitizeUrl('data:image/png;base64,iVBORw0KGgo=', { allowDataImage: false }),
            ''
        );
    });

    it('remove tags, event handlers, estilos inline e payloads XSS em sanitizeHtml', () => {
        const vectors = [
            {
                input: '<p>Seguro</p><script>alert(1)</script>',
                forbidden: ['<script', 'alert(1)'],
                required: ['<p>Seguro</p>']
            },
            {
                input: '<scr<script>ipt>alert(1)</script>',
                forbidden: ['<script', 'alert(1)']
            },
            {
                input: '<script/xss>alert(1)</script>',
                forbidden: ['<script', 'alert(1)']
            },
            {
                input: '<img src="./assets/img/momentos/momento-1.webp" onerror=alert(1) onclick="evil()">',
                forbidden: ['onerror', 'onclick', 'evil('],
                required: ['<img src="./assets/img/momentos/momento-1.webp">']
            },
            {
                input: '<img/src="./assets/img/momentos/momento-1.webp"/onerror=alert(1)>',
                forbidden: ['onerror']
            },
            {
                input: '<svg onload=alert(1)><circle r="10"></circle></svg>',
                forbidden: ['<svg', 'onload', 'alert(1)']
            },
            {
                input: '<svg/onload=alert(1)>',
                forbidden: ['<svg', 'onload', 'alert(1)']
            },
            {
                input: '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
                forbidden: ['<iframe', 'srcdoc', '<script']
            },
            {
                input: '<style>body { background: url(javascript:alert(1)); }</style><p style="color:red">Texto</p>',
                forbidden: ['<style', 'style=', 'javascript:'],
                required: ['<p>Texto</p>']
            },
            {
                input: '<a href="javascript:alert(1)">Link 1</a><a href="&#106;avascript:alert(1)">Link 2</a>',
                forbidden: ['javascript:', 'href='],
                required: ['<a>Link 1</a><a>Link 2</a>']
            },
            {
                input: '<textarea>Texto <script>alert(1)</script></textarea>',
                forbidden: ['<script>'],
                required: ['<textarea>Texto &lt;script&gt;alert(1)&lt;/script&gt;</textarea>']
            },
            {
                input: '<!-- <script>alert(1)</script> --><div title="a>b" onfocus=`alert(1)`>Ok</div>',
                forbidden: ['<!--', '<script', 'onfocus'],
                required: ['<div title="a&gt;b">Ok</div>']
            }
        ];

        for (const vector of vectors) {
            const output = sanitizeHtml(vector.input);
            for (const bad of vector.forbidden || []) {
                assert.equal(output.toLowerCase().includes(bad.toLowerCase()), false, `Payload vazou (${bad}): ${output}`);
            }
            for (const good of vector.required || []) {
                assert.equal(output.includes(good), true, `Conteudo seguro esperado (${good}) ausente em: ${output}`);
            }
        }
    });

    it('preserva estrutura valida dos templates HTML em src/pages sem scripts ou style inline', () => {
        const pageFiles = collectFilesByExtension(path.join(ROOT_DIR, 'src/pages'), ['.html']);
        assert.ok(pageFiles.length >= 10);

        for (const filePath of pageFiles) {
            const raw = fs.readFileSync(filePath, 'utf8');
            const sanitized = sanitizeHtml(raw);
            assert.ok(sanitized.length > 0, `Template vazio apos sanitizacao: ${filePath}`);
            assert.equal(/<script\b/i.test(sanitized), false);
            assert.equal(/\bon[a-z]+\s*=/i.test(sanitized), false);
            assert.equal(/\bstyle\s*=/i.test(sanitized), false);
        }

        const momentosSanitized = sanitizeHtml(fs.readFileSync(path.join(ROOT_DIR, 'src/pages/momentos.html'), 'utf8'));
        assert.ok(momentosSanitized.includes('id="gallery-view"'));
        assert.ok(momentosSanitized.includes('id="desktop-add-moment-btn"'));
        assert.ok(momentosSanitized.includes('role="dialog"'));

        const plansSanitized = sanitizeHtml(fs.readFileSync(path.join(ROOT_DIR, 'src/pages/plans.html'), 'utf8'));
        assert.ok(plansSanitized.includes('id="plans-list"'));
        assert.ok(plansSanitized.includes('id="import-file-input"'));
    });

    it('constroi nos seguros com dom-helpers sem interpretar strings como HTML', () => {
        const doc = createMockDocument();
        const container = doc.createElement('div');

        const maliciousLink = createElement(
            'a',
            {
                className: 'demo-link',
                text: '<img src=x onerror=alert(1)>',
                attrs: {
                    href: 'javascript:alert(1)',
                    onclick: 'alert(1)',
                    style: 'color:red',
                    'aria-label': 'Link seguro'
                },
                dataset: { id: 10 }
            },
            doc
        );

        assert.equal(maliciousLink.textContent, '<img src=x onerror=alert(1)>');
        assert.equal(maliciousLink.childNodes.length, 0);
        assert.equal(maliciousLink.hasAttribute('href'), false);
        assert.equal(maliciousLink.hasAttribute('onclick'), false);
        assert.equal(maliciousLink.hasAttribute('style'), false);
        assert.equal(maliciousLink.getAttribute('aria-label'), 'Link seguro');
        assert.equal(maliciousLink.dataset.id, '10');

        container.appendChild(maliciousLink);
        assert.equal(container.childNodes.length, 1);
        clearElement(container);
        assert.equal(container.childNodes.length, 0);

        renderEmptyState(container, 'li', 'empty-state', 'Nenhum item');
        assert.equal(container.childNodes.length, 1);
        assert.equal(container.firstChild.textContent, 'Nenhum item');

        renderSafeHtml(container, '<p>Seguro</p><script>alert(1)</script>');
        assert.equal(container.textContent.includes('<script'), false);

        // Valida tambem a segunda camada de sanitizacao baseada em DOMParser
        class MockDomParser {
            parseFromString() {
                const body = doc.createElement('body');
                const badScript = doc.createElement('script');
                badScript.textContent = 'alert(1)';
                const badImg = doc.createElement('img');
                badImg.attributes = [
                    { name: 'src', value: 'javascript:alert(1)' },
                    { name: 'onerror', value: 'alert(1)' },
                    { name: 'alt', value: 'Segura' }
                ];
                const safeP = doc.createElement('p');
                safeP.attributes = [{ name: 'style', value: 'color:red' }];
                safeP.appendChild(doc.createTextNode('Conteudo seguro'));
                const extLink = doc.createElement('a');
                extLink.attributes = [
                    { name: 'href', value: 'https://example.com/ref' },
                    { name: 'target', value: '_blank' },
                    { name: 'name', value: 'frappe' }
                ];
                extLink.appendChild(doc.createTextNode('Externo'));
                body.appendChild(badScript);
                body.appendChild(badImg);
                body.appendChild(safeP);
                body.appendChild(extLink);
                return { body };
            }
        }
        renderSafeHtml(container, '<p>Teste</p>', MockDomParser);
        assert.equal(container.childNodes.length, 3);
        assert.equal(container.childNodes[0].tagName, 'IMG');
        assert.equal(container.childNodes[0].hasAttribute('src'), false);
        assert.equal(container.childNodes[0].hasAttribute('onerror'), false);
        assert.equal(container.childNodes[0].getAttribute('alt'), 'Segura');
        assert.equal(container.childNodes[1].tagName, 'P');
        assert.equal(container.childNodes[1].hasAttribute('style'), false);
        assert.equal(container.childNodes[1].textContent, 'Conteudo seguro');
        assert.equal(container.childNodes[2].tagName, 'A');
        assert.equal(container.childNodes[2].getAttribute('href'), 'https://example.com/ref');
        assert.equal(container.childNodes[2].getAttribute('rel'), 'noopener noreferrer');
        assert.equal(container.childNodes[2].hasAttribute('name'), false);

        const checked = sanitizeAttribute('a', 'href', 'https://example.com');
        assert.deepEqual(checked, { allowed: true, name: 'href', value: 'https://example.com' });
    });

    it('rejeita imageUrl insegura no MomentsService e valida views permitidas no Bujo', () => {
        const storage = createMemoryStorage();
        storage.setItem(
            'nossoMoments',
            JSON.stringify([
                { id: 1, imageUrl: 'javascript:alert(1)', caption: 'XSS', likes: 0, comments: [] },
                { id: 2, imageUrl: 'data:image/svg+xml,<svg onload=alert(1)>', caption: 'SVG XSS', likes: 0, comments: [] },
                { id: 3, imageUrl: './assets/img/momentos/momento-1.webp', caption: 'Valido', likes: 2, comments: [] }
            ])
        );

        const service = new MomentsService({ storage });
        assert.equal(service.getMoments().length, 1);
        assert.equal(service.getMoments()[0].caption, 'Valido');

        assert.equal(service.addMoment('javascript:alert(1)', 'XSS'), null);
        assert.equal(service.addMoment('data:text/html,<script>alert(1)</script>', 'XSS'), null);
        assert.equal(service.addMoment('data:image/svg+xml;base64,PHN2Zz4=', 'XSS'), null);
        assert.ok(service.addMoment('data:image/png;base64,iVBORw0KGgo=', 'Imagem raster valida'));

        assert.equal(isValidBujoView('dashboard'), true);
        assert.equal(isValidBujoView('habits'), true);
        assert.equal(isValidBujoView('../secrets'), false);
        assert.equal(isValidBujoView('dashboard?x=1'), false);
        assert.equal(isValidBujoView(''), false);
    });

    it('protege contra DOM Clobbering, garante rel noopener em links externos e bloqueia Prototype Pollution', () => {
        // Bloqueio de atributo name e IDs reservados
        const clobberHtml = [
            '<img name="frappe" src="./assets/img/momentos/momento-1.webp">',
            '<form id="document"><input name="action"><input name="reset"><button id="submit">Ok</button></form>',
            '<div id="location"><span id="plans-list">Seguro</span></div>',
            '<meta charset="utf-8"><p>Apos meta</p>',
            '<svg onload="alert(1)"/><p>Apos svg self-closing</p>',
            '<svg><script>alert(1)</script></svg><p>Apos svg</p>'
        ].join('');

        const cleaned = sanitizeHtml(clobberHtml);
        assert.equal(/\bname\s*=/i.test(cleaned), false);
        assert.equal(cleaned.includes('id="document"'), false);
        assert.equal(cleaned.includes('id="submit"'), false);
        assert.equal(cleaned.includes('id="location"'), false);
        assert.equal(cleaned.includes('id="plans-list"'), true);
        assert.equal(cleaned.includes('<p>Apos meta</p>'), true);
        assert.equal(cleaned.includes('<p>Apos svg self-closing</p>'), true);
        assert.equal(cleaned.includes('<p>Apos svg</p>'), true);
        assert.equal(cleaned.includes('onload'), false);

        assert.equal(isSafeDomId('plans-list'), true);
        assert.equal(isSafeDomId('frappe'), false);
        assert.equal(isSafeDomId('__proto__'), false);
        assert.equal(isSafeDomId('constructor'), false);
        assert.equal(isSafeDomId('attributes'), false);
        assert.equal(isSafeDomId('123-invalid'), false);

        // Enforces rel noopener noreferrer em links externos e target=_blank
        assert.equal(isExternalUrl('https://example.com', 'https://demo.local'), true);
        assert.equal(isExternalUrl('https://demo.local/pagina', 'https://demo.local'), false);
        assert.equal(isExternalUrl('./local.html'), false);
        assert.equal(buildSafeLinkRel('external', { external: true }), 'external noopener noreferrer');

        const externalSanitized = sanitizeHtml('<a href="https://example.com/docs" target="_blank">Docs</a>');
        assert.ok(externalSanitized.includes('href="https://example.com/docs"'));
        assert.ok(externalSanitized.includes('target="_blank"'));
        assert.ok(externalSanitized.includes('rel="noopener noreferrer"'));

        const externalWithoutTarget = sanitizeHtml('<a href="https://example.com" rel="external evil">Site</a>');
        assert.ok(externalWithoutTarget.includes('rel="external noopener noreferrer"'));
        assert.equal(externalWithoutTarget.includes('evil'), false);

        const internalTargetBlank = sanitizeHtml('<a href="#/journal" target="_blank">Abrir</a>');
        assert.ok(internalTargetBlank.includes('rel="noopener noreferrer"'));

        const doc = createMockDocument();
        const externalAnchor = createElement(
            'a',
            {
                text: 'Referencia',
                attrs: {
                    href: 'https://example.com/guia',
                    target: '_blank',
                    name: 'location',
                    id: 'frappe',
                    onclick: true
                }
            },
            doc
        );
        assert.equal(externalAnchor.getAttribute('href'), 'https://example.com/guia');
        assert.equal(externalAnchor.getAttribute('rel'), 'noopener noreferrer');
        assert.equal(externalAnchor.hasAttribute('name'), false);
        assert.equal(externalAnchor.hasAttribute('id'), false);
        assert.equal(externalAnchor.hasAttribute('onclick'), false);

        // safeResetForm tolera propriedade reset clobbered sem erro
        let resetCalled = false;
        safeResetForm({ reset: { tagName: 'INPUT' } });
        safeResetForm({ reset: () => { resetCalled = true; } });
        assert.equal(resetCalled, true);

        // Prototype Pollution e normalizacao defensiva em store, bujo, moments e router
        const pollutedSource = JSON.parse('{"ok":1,"__proto__":{"polluted":true},"constructor":{"bad":1}}');
        const cloned = deepClone(pollutedSource);
        assert.equal(Object.hasOwn(cloned, '__proto__'), false);
        assert.equal(Object.hasOwn(cloned, 'constructor'), false);
        assert.equal(cloned.ok, 1);
        assert.equal({}.polluted, undefined);

        assert.equal(addBujoCollection({}, '__proto__').ok, false);
        assert.equal(addBujoCollection({}, 'constructor').ok, false);
        assert.equal(addBujoHabit({}, '2026-12', 'prototype', 2026, 11).ok, false);

        const cleanBujo = normalizeBujoState({
            user: { name: '   ' },
            collections: { __proto__: ['x'], Livros: ['Duna', 123] },
            finances: { '2026-12': [{ description: 'Ok', amount: 10, type: 'income' }, { description: 'Bad', amount: -5, type: 'income' }] }
        });
        assert.equal(cleanBujo.user.name, 'Visitante Demo');
        assert.deepEqual(cleanBujo.collections, { Livros: ['Duna'] });
        assert.equal(cleanBujo.finances['2026-12'].length, 1);

        const cleanMoment = sanitizeMomentRecord({
            id: 10,
            imageUrl: './assets/img/momentos/momento-1.webp',
            caption: 'Legenda\u0000limpa',
            likes: -5,
            extraField: 'ignorado'
        });
        assert.equal(Object.hasOwn(cleanMoment, 'extraField'), false);
        assert.equal(cleanMoment.likes, 0);
        assert.equal(cleanMoment.caption, 'Legenda limpa');

        assert.equal(normalizeHashPath('javascript:alert(1)'), '#/');
        assert.equal(normalizeHashPath('//evil.example'), '#/');
        assert.equal(normalizeHashPath('data:text/html,<script>'), '#/');
    });
});

describe('logger estruturado', () => {
    it('permanece desligado por padrao (silent) e respeita hierarquia de niveis quando ativado', () => {
        assert.equal(DEFAULT_LOG_LEVEL, 'silent');
        assert.equal(getLogLevel(), 'silent');

        const recorded = [];
        const sink = {
            error: (entry) => recorded.push(['error', entry]),
            warn: (entry) => recorded.push(['warn', entry]),
            info: (entry) => recorded.push(['info', entry]),
            debug: (entry) => recorded.push(['debug', entry])
        };

        const logger = createLogger('teste', { sink });
        assert.equal(logger.getLevel(), 'silent');
        assert.equal(logger.error('falha'), null);
        assert.equal(logger.warn('aviso'), null);
        assert.equal(logger.info('info'), null);
        assert.equal(logger.debug('debug'), null);
        assert.equal(recorded.length, 0);

        logger.setLevel('warn');
        logger.debug('ignorado');
        logger.info('ignorado');
        const warnEntry = logger.warn('atencao', { route: '#/planos' });
        const errEntry = logger.error('erro critico', { code: 500 });

        assert.equal(recorded.length, 2);
        assert.equal(warnEntry.level, 'warn');
        assert.equal(warnEntry.namespace, 'teste');
        assert.deepEqual(warnEntry.context, { route: '#/planos' });
        assert.ok(typeof warnEntry.timestamp === 'string' && warnEntry.timestamp.length > 10);
        assert.equal(errEntry.level, 'error');

        logger.setLevel('nivel-inexistente');
        assert.equal(logger.getLevel(), 'silent');

        configureLogger({ level: 'silent', sink: null });
        assert.equal(getLogLevel(), 'silent');
    });
});

describe('ciclo de vida e limpeza de listeners (AbortController)', () => {
    it('remove listeners em re-renderizacoes e desmontagem de rota sem vazamento', () => {
        const globalBus = new EventTarget();
        const routeScope = createEventScope();
        let routeHits = 0;
        let child1Hits = 0;
        let child2Hits = 0;
        let disposedCount = 0;

        routeScope.on(globalBus, 'momentsUpdated', () => {
            routeHits += 1;
        });

        // Primeira renderizacao do sub-modulo
        const render1 = routeScope.createChildScope();
        render1.on(globalBus, 'momentsUpdated', () => {
            child1Hits += 1;
        });
        render1.onDispose(() => {
            disposedCount += 1;
        });

        globalBus.dispatchEvent(new Event('momentsUpdated'));
        assert.equal(routeHits, 1);
        assert.equal(child1Hits, 1);

        // Re-renderizacao descarta listeners antigos antes de registrar novos
        render1.dispose();
        const render2 = routeScope.createChildScope();
        render2.on(globalBus, 'momentsUpdated', () => {
            child2Hits += 1;
        });

        globalBus.dispatchEvent(new Event('momentsUpdated'));
        assert.equal(routeHits, 2);
        assert.equal(child1Hits, 1);
        assert.equal(child2Hits, 1);
        assert.equal(disposedCount, 1);

        // Troca de rota descarta rota e todos os escopos filhos ativos
        routeScope.dispose();
        globalBus.dispatchEvent(new Event('momentsUpdated'));
        assert.equal(routeHits, 2);
        assert.equal(child1Hits, 1);
        assert.equal(child2Hits, 1);

        // Escopo criado a partir de sinal ja abortado nao registra novos listeners
        let afterAbortHits = 0;
        const staleChild = createEventScope(routeScope.signal);
        staleChild.on(globalBus, 'momentsUpdated', () => {
            afterAbortHits += 1;
        });
        globalBus.dispatchEvent(new Event('momentsUpdated'));
        assert.equal(afterAbortHits, 0);
    });
});

describe('auditoria estatica de anti-padroes', () => {
    it('nao possui innerHTML nem console.* em modulos de producao em src/js', () => {
        const jsFiles = collectFilesByExtension(path.join(ROOT_DIR, 'src/js'), ['.js']);
        assert.ok(jsFiles.length >= 20);

        for (const filePath of jsFiles) {
            const rel = path.relative(ROOT_DIR, filePath);
            const source = fs.readFileSync(filePath, 'utf8');

            assert.equal(
                /\.innerHTML\b/.test(source),
                false,
                `innerHTML encontrado em ${rel}`
            );
            assert.equal(
                /\beval\s*\(|\bnew\s+Function\s*\(/.test(source),
                false,
                `Execucao dinamica proibida encontrada em ${rel}`
            );

            if (rel !== 'src/js/core/logger.js') {
                assert.equal(
                    /\bconsole\s*\./.test(source),
                    false,
                    `console.* encontrado em ${rel}`
                );
            }
        }
    });

    it('declara CSP restritiva em index.html e exige noopener em links externos', () => {
        const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
        const cspMatch = indexHtml.match(/<meta\s+http-equiv=["']Content-Security-Policy["']\s+content=(?:"([^"]+)"|'([^']+)')/i);
        assert.ok(cspMatch, 'Meta tag Content-Security-Policy ausente em index.html');
        const csp = cspMatch[1] || cspMatch[2];

        assert.ok(csp.includes("default-src 'self'"));
        assert.ok(csp.includes("base-uri 'none'"));
        assert.ok(csp.includes("object-src 'none'"));
        assert.ok(csp.includes("form-action 'self'"));
        assert.ok(csp.includes("frame-src 'none'"));
        assert.ok(csp.includes("img-src 'self' data:"));
        assert.ok(csp.includes("media-src 'self'"));
        assert.ok(csp.includes("connect-src 'self'"));
        assert.equal(csp.includes("'unsafe-inline'"), false, 'CSP nao deve permitir unsafe-inline');
        assert.equal(csp.includes("'unsafe-eval'"), false, 'CSP nao deve permitir unsafe-eval');
        assert.equal(csp.includes('frame-ancestors'), false, 'frame-ancestors nao e suportado em meta CSP');
        assert.ok(indexHtml.includes('<meta name="referrer" content="no-referrer">'));

        const htmlFiles = [
            path.join(ROOT_DIR, 'index.html'),
            ...collectFilesByExtension(path.join(ROOT_DIR, 'src/pages'), ['.html'])
        ];

        for (const filePath of htmlFiles) {
            const content = fs.readFileSync(filePath, 'utf8');
            const anchorMatches = content.match(/<a\b[^>]*>/gi) || [];
            for (const tag of anchorMatches) {
                const isExternalOrBlank = /href\s*=\s*["']https?:\/\//i.test(tag) || /target\s*=\s*["']_blank["']/i.test(tag);
                if (isExternalOrBlank) {
                    assert.ok(
                        /rel\s*=\s*["'][^"']*\bnoopener\b/i.test(tag),
                        `Link externo ou target="_blank" sem rel="noopener" em ${path.relative(ROOT_DIR, filePath)}: ${tag}`
                    );
                }
            }
        }

        assert.equal(fs.existsSync(path.join(ROOT_DIR, 'SECURITY.md')), true);
        assert.equal(fs.existsSync(path.join(ROOT_DIR, 'docs/THREAT-MODEL.md')), true);
    });

    it('nao possui atributos style inline nem emojis nos arquivos da aplicacao', () => {
        const targetFiles = [
            path.join(ROOT_DIR, 'index.html'),
            path.join(ROOT_DIR, 'sw.js'),
            path.join(ROOT_DIR, 'manifest.json'),
            path.join(ROOT_DIR, 'SECURITY.md'),
            path.join(ROOT_DIR, 'README.md'),
            path.join(ROOT_DIR, 'ARCHITECTURE.md'),
            path.join(ROOT_DIR, 'CHANGELOG.md'),
            path.join(ROOT_DIR, 'docs/THREAT-MODEL.md'),
            path.join(ROOT_DIR, 'docs/TESTING.md'),
            ...collectFilesByExtension(path.join(ROOT_DIR, 'scripts'), ['.js']),
            ...collectFilesByExtension(path.join(ROOT_DIR, 'src'), ['.js', '.html', '.css']),
            ...collectFilesByExtension(path.join(ROOT_DIR, 'tests'), ['.js'])
        ];

        const emojiRegex = /\p{Extended_Pictographic}/u;

        for (const filePath of targetFiles) {
            const rel = path.relative(ROOT_DIR, filePath);
            const content = fs.readFileSync(filePath, 'utf8');

            if (filePath.endsWith('.html') || filePath.endsWith('.js')) {
                if (!rel.startsWith('tests/')) {
                    assert.equal(
                        /\bstyle\s*=\s*["'`]/i.test(content),
                        false,
                        `Estilo inline encontrado em ${rel}`
                    );
                }
            }

            assert.equal(
                emojiRegex.test(content),
                false,
                `Emoji encontrado em ${rel}`
            );
        }
    });
});
