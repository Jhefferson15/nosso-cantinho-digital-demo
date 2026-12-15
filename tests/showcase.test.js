import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createStaticServer } from '../scripts/serve.js';
import {
    applyCaptureFilter,
    computeNextIndex,
    initShowcase,
    isSafeLocalAssetPath,
    setActiveNavTarget
} from '../docs/showcase/showcase.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const SHOWCASE_DIR = path.join(ROOT_DIR, 'docs/showcase');
const EMOJI_REGEX = /\p{Extended_Pictographic}/u;

function createMockElement(tagName = 'div', attrs = {}) {
    const listeners = new Map();
    const classes = new Set();
    const attrMap = new Map(Object.entries(attrs));

    const el = {
        tagName: tagName.toUpperCase(),
        hidden: false,
        disabled: false,
        textContent: '',
        focusCalls: 0,
        children: [],
        ownerDoc: null,
        classList: {
            add: (...names) => names.forEach((n) => classes.add(n)),
            remove: (...names) => names.forEach((n) => classes.delete(n)),
            toggle: (name, force) => {
                if (force === undefined) {
                    if (classes.has(name)) classes.delete(name);
                    else classes.add(name);
                } else if (force) {
                    classes.add(name);
                } else {
                    classes.delete(name);
                }
            },
            contains: (name) => classes.has(name)
        },
        setAttribute: (name, value) => attrMap.set(String(name), String(value)),
        getAttribute: (name) => (attrMap.has(String(name)) ? attrMap.get(String(name)) : null),
        hasAttribute: (name) => attrMap.has(String(name)),
        addEventListener: (type, handler, options = {}) => {
            if (options?.signal?.aborted) return;
            if (!listeners.has(type)) listeners.set(type, new Set());
            const entry = { handler, once: Boolean(options?.once) };
            listeners.get(type).add(entry);
            if (options?.signal) {
                options.signal.addEventListener(
                    'abort',
                    () => listeners.get(type)?.delete(entry),
                    { once: true }
                );
            }
        },
        dispatchEvent: (event) => {
            const evt = {
                target: el,
                defaultPrevented: false,
                preventDefault() {
                    this.defaultPrevented = true;
                },
                ...event
            };
            const set = listeners.get(evt.type);
            if (!set) return true;
            for (const entry of [...set]) {
                if (entry.once) set.delete(entry);
                entry.handler(evt);
            }
            return !evt.defaultPrevented;
        },
        querySelector: (selector) => {
            if (selector === 'img') {
                return el.children.find((child) => child.tagName === 'IMG') || null;
            }
            return null;
        },
        contains: (candidate) => candidate === el || el.children.includes(candidate),
        focus: () => {
            el.focusCalls += 1;
            if (el.ownerDoc) {
                el.ownerDoc.activeElement = el;
            }
        }
    };

    return el;
}

describe('vitrine estatica em docs/showcase', () => {
    it('contem todos os arquivos esperados sem emojis, CRLF, PII, style inline ou URLs externas', () => {
        const files = [
            'docs/showcase/index.html',
            'docs/showcase/styles.css',
            'docs/showcase/showcase.js',
            'docs/showcase/README.md'
        ];

        const piiPatterns = [
            /@gmail\.com\b/i,
            /@hotmail\.com\b/i,
            /@outlook\.com\b/i,
            /@yahoo\.com\b/i,
            /\/home\/[a-z0-9_-]+\//i,
            /BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY/
        ];

        for (const relPath of files) {
            const fullPath = path.join(ROOT_DIR, relPath);
            assert.equal(fs.existsSync(fullPath), true, `Arquivo ausente: ${relPath}`);
            const rawBuffer = fs.readFileSync(fullPath);
            const text = rawBuffer.toString('utf8');
            assert.ok(text.trim().length > 0, `Arquivo vazio: ${relPath}`);
            assert.equal(rawBuffer.includes('\r\n'), false, `CRLF detectado em ${relPath}`);
            assert.equal(EMOJI_REGEX.test(text), false, `Emoji detectado em ${relPath}`);

            for (const pattern of piiPatterns) {
                assert.equal(pattern.test(text), false, `PII/padrao sensivel (${pattern}) em ${relPath}`);
            }

            if (relPath.endsWith('.html') || relPath.endsWith('.js')) {
                assert.equal(/\bstyle\s*=\s*["'`]/i.test(text), false, `Style inline em ${relPath}`);
            }
            if (relPath.endsWith('.html') || relPath.endsWith('.css') || relPath.endsWith('.js')) {
                const foundUrls = text.match(/https?:\/\/[^\s"'`)<>]+/gi) || [];
                for (const url of foundUrls) {
                    assert.ok(
                        url.startsWith('http://127.0.0.1:8080/'),
                        `URL externa inesperada na vitrine em ${relPath}: ${url}`
                    );
                }
                assert.equal(
                    /\b(?:src|href|action)\s*=\s*["']https?:/i.test(text),
                    false,
                    `Atributo externo encontrado em ${relPath}`
                );
            }
        }

        const showcaseJs = fs.readFileSync(path.join(SHOWCASE_DIR, 'showcase.js'), 'utf8');
        assert.equal(/\.innerHTML\b/.test(showcaseJs), false);
        assert.equal(/\beval\s*\(|\bnew\s+Function\s*\(/.test(showcaseJs), false);
        assert.equal(/\bconsole\s*\./.test(showcaseJs), false);
    });

    it('declara secoes obrigatorias, CSP segura e referencias exclusivas a assets locais existentes', () => {
        const html = fs.readFileSync(path.join(SHOWCASE_DIR, 'index.html'), 'utf8');

        // Sem scripts inline (apenas tag script com src)
        const scriptTags = html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || [];
        assert.equal(scriptTags.length, 1);
        assert.ok(scriptTags[0].includes('src="./showcase.js"'));
        assert.match(scriptTags[0], /^<script\b[^>]*><\/script>$/i);

        // CSP restritiva e referrer
        assert.ok(html.includes('http-equiv="Content-Security-Policy"'));
        assert.equal(html.includes("'unsafe-inline'"), false);
        assert.equal(html.includes("'unsafe-eval'"), false);
        assert.ok(html.includes('<meta name="referrer" content="no-referrer">'));

        // Landmarks de acessibilidade e secoes solicitadas
        const requiredMarkers = [
            'class="skip-link"',
            'id="conteudo-principal"',
            'id="proposta"',
            'id="aviso-ficticio"',
            'id="funcionalidades"',
            'id="arquitetura"',
            'id="capturas"',
            'id="stack"',
            'id="qualidade"',
            'id="publicacao"',
            'id="roadmap"',
            'role="dialog"',
            'aria-modal="true"',
            'aria-live="polite"',
            'Restaurar dados demo',
            'acorde-manha.wav',
            'brisa-tarde.wav'
        ];
        for (const marker of requiredMarkers) {
            assert.ok(html.includes(marker), `Marcador obrigatorio ausente em docs/showcase/index.html: ${marker}`);
        }

        // Verifica existencia fisica de todos os recursos referenciados por src, href local e data-zoom-src
        const pathMatches = [
            ...[...html.matchAll(/\bsrc="([^"]+)"/g)].map((m) => m[1]),
            ...[...html.matchAll(/\bdata-zoom-src="([^"]+)"/g)].map((m) => m[1]),
            ...[...html.matchAll(/\bhref="(\.[^"]+)"/g)].map((m) => m[1])
        ];
        assert.ok(pathMatches.length >= 15);

        for (const relRef of pathMatches) {
            const resolved = path.resolve(SHOWCASE_DIR, relRef);
            assert.equal(
                resolved.startsWith(ROOT_DIR + path.sep),
                true,
                `Referencia fora do repositorio: ${relRef}`
            );
            assert.equal(fs.existsSync(resolved), true, `Asset/arquivo referenciado nao existe: ${relRef}`);
        }

        // Todas as 8 imagens WebP de momentos/galeria + icone SVG/PNG devem ser exibidos
        const expectedAssets = [
            '../../assets/icons/icon.svg',
            '../../assets/icons/icon-192x192.png',
            '../../assets/img/momentos/momento-1.webp',
            '../../assets/img/momentos/momento-2.webp',
            '../../assets/img/momentos/momento-3.webp',
            '../../assets/img/momentos/momento-4.webp',
            '../../assets/img/galeria/galeria-1.webp',
            '../../assets/img/galeria/galeria-2.webp',
            '../../assets/img/galeria/galeria-3.webp',
            '../../assets/img/galeria/galeria-4.webp'
        ];
        for (const asset of expectedAssets) {
            assert.ok(html.includes(asset), `Asset local existente nao exibido na vitrine: ${asset}`);
        }

        // Documentacao de publicacao futura e execucao separada presente no README da vitrine e raiz
        const showcaseReadme = fs.readFileSync(path.join(SHOWCASE_DIR, 'README.md'), 'utf8');
        assert.ok(showcaseReadme.includes('GitHub Pages'));
        assert.ok(showcaseReadme.includes('upload-pages-artifact'));
        assert.ok(showcaseReadme.includes('npm start'));

        const rootReadme = fs.readFileSync(path.join(ROOT_DIR, 'README.md'), 'utf8');
        assert.ok(rootReadme.includes('docs/showcase/'));
    });

    it('valida caminhos locais seguros, indices circulares, filtros e lightbox interativo em showcase.js', () => {
        assert.equal(isSafeLocalAssetPath('../../assets/img/momentos/momento-1.webp'), '../../assets/img/momentos/momento-1.webp');
        assert.equal(isSafeLocalAssetPath('./assets/icons/icon-192x192.png'), './assets/icons/icon-192x192.png');
        assert.equal(isSafeLocalAssetPath('../../assets/../../etc/passwd.png'), '');
        assert.equal(isSafeLocalAssetPath('javascript:alert(1)'), '');
        assert.equal(isSafeLocalAssetPath('https://example.com/a.png'), '');
        assert.equal(isSafeLocalAssetPath('data:image/svg+xml,<svg></svg>'), '');
        assert.equal(isSafeLocalAssetPath('..\\..\\assets\\img\\a.svg'), '');

        assert.equal(computeNextIndex(0, 4, -1), 3);
        assert.equal(computeNextIndex(3, 4, 1), 0);
        assert.equal(computeNextIndex(-1, 0, 1), -1);

        const cardBujo = createMockElement('article', { 'data-category': 'bujo' });
        const cardGaleria = createMockElement('article', { 'data-category': 'galeria' });
        const btnAll = createMockElement('button', { 'data-filter': 'all', 'aria-pressed': 'true' });
        const btnBujo = createMockElement('button', { 'data-filter': 'bujo', 'aria-pressed': 'false' });
        const statusEl = createMockElement('p');

        const visibleBujo = applyCaptureFilter({
            cards: [cardBujo, cardGaleria],
            buttons: [btnAll, btnBujo],
            statusElement: statusEl,
            category: 'bujo'
        });
        assert.equal(visibleBujo, 1);
        assert.equal(cardBujo.hidden, false);
        assert.equal(cardGaleria.hidden, true);
        assert.equal(btnBujo.getAttribute('aria-pressed'), 'true');
        assert.equal(btnAll.getAttribute('aria-pressed'), 'false');

        // Testa initShowcase com mock de Document completo
        const docListeners = new Map();
        const zoomImg1 = createMockElement('img', { alt: 'Cena 1' });
        const zoomBtn1 = createMockElement('button', {
            'data-zoom-src': '../../assets/img/momentos/momento-1.webp',
            'data-zoom-title': 'Titulo 1',
            'data-zoom-desc': 'Descricao 1'
        });
        zoomBtn1.children.push(zoomImg1);

        const zoomImg2 = createMockElement('img', { alt: 'Cena 2' });
        const zoomBtn2 = createMockElement('button', {
            'data-zoom-src': '../../assets/img/galeria/galeria-1.webp',
            'data-zoom-title': 'Titulo 2',
            'data-zoom-desc': 'Descricao 2'
        });
        zoomBtn2.children.push(zoomImg2);

        const lightbox = createMockElement('div', { 'aria-hidden': 'true' });
        lightbox.hidden = true;
        const lightboxImage = createMockElement('img');
        const lightboxTitle = createMockElement('h2');
        const lightboxDesc = createMockElement('figcaption');
        const closeBtn = createMockElement('button');
        const prevBtn = createMockElement('button');
        const nextBtn = createMockElement('button');
        lightbox.children.push(closeBtn, prevBtn, nextBtn);

        const mockDoc = {
            activeElement: null,
            querySelectorAll: (selector) => {
                if (selector === '.filter-btn') return [btnAll, btnBujo];
                if (selector === '.capture-card') return [cardBujo, cardGaleria];
                if (selector === '.asset-zoom-btn') return [zoomBtn1, zoomBtn2];
                return [];
            },
            getElementById: (id) => {
                const map = {
                    'filter-status': statusEl,
                    'showcase-lightbox': lightbox,
                    'lightbox-image': lightboxImage,
                    'lightbox-title': lightboxTitle,
                    'lightbox-desc': lightboxDesc,
                    'lightbox-close': closeBtn,
                    'lightbox-prev': prevBtn,
                    'lightbox-next': nextBtn
                };
                return map[id] || null;
            },
            addEventListener: (type, handler, options = {}) => {
                if (!docListeners.has(type)) docListeners.set(type, new Set());
                const entry = { handler };
                docListeners.get(type).add(entry);
                if (options?.signal) {
                    options.signal.addEventListener(
                        'abort',
                        () => docListeners.get(type)?.delete(entry),
                        { once: true }
                    );
                }
            }
        };

        for (const el of [zoomBtn1, zoomBtn2, closeBtn, prevBtn, nextBtn, lightbox]) {
            el.ownerDoc = mockDoc;
        }

        const handle = initShowcase(mockDoc);
        assert.ok(handle);

        // Filtro por clique
        btnBujo.dispatchEvent({ type: 'click' });
        assert.equal(cardGaleria.hidden, true);
        btnAll.dispatchEvent({ type: 'click' });
        assert.equal(cardGaleria.hidden, false);

        // Abre lightbox no item 1 e navega para item 2
        zoomBtn1.dispatchEvent({ type: 'click' });
        assert.equal(lightbox.hidden, false);
        assert.equal(lightbox.getAttribute('aria-hidden'), 'false');
        assert.equal(lightboxImage.getAttribute('src'), '../../assets/img/momentos/momento-1.webp');
        assert.equal(lightboxTitle.textContent, 'Titulo 1');
        assert.equal(mockDoc.activeElement, closeBtn);

        nextBtn.dispatchEvent({ type: 'click' });
        assert.equal(lightboxImage.getAttribute('src'), '../../assets/img/galeria/galeria-1.webp');

        // Focus trap com Tab no ultimo elemento volta para closeBtn
        mockDoc.activeElement = nextBtn;
        let tabPrevented = false;
        for (const entry of docListeners.get('keydown') || []) {
            entry.handler({
                key: 'Tab',
                shiftKey: false,
                preventDefault: () => {
                    tabPrevented = true;
                }
            });
        }
        assert.equal(tabPrevented, true);
        assert.equal(mockDoc.activeElement, closeBtn);

        // Escape fecha lightbox e retorna foco para zoomBtn1
        for (const entry of docListeners.get('keydown') || []) {
            entry.handler({ key: 'Escape', preventDefault: () => {} });
        }
        assert.equal(lightbox.hidden, true);
        assert.equal(lightbox.getAttribute('aria-hidden'), 'true');
        assert.equal(mockDoc.activeElement, zoomBtn1);

        handle.destroy();
    });

    it('gerencia gaveta mobile, menu Mais, ScrollSpy e lightbox limitado a capturas visiveis', () => {
        const docListeners = new Map();
        const cardA = createMockElement('article', { 'data-category': 'bujo' });
        const cardB = createMockElement('article', { 'data-category': 'galeria' });
        const zoomA = createMockElement('button', {
            'data-zoom-src': '../../assets/img/momentos/momento-1.webp',
            'data-zoom-title': 'Visivel A',
            'data-zoom-desc': 'Desc A'
        });
        const zoomB = createMockElement('button', {
            'data-zoom-src': '../../assets/img/galeria/galeria-1.webp',
            'data-zoom-title': 'Oculta B',
            'data-zoom-desc': 'Desc B'
        });
        zoomA.closest = (sel) => (sel === '.capture-card' ? cardA : null);
        zoomB.closest = (sel) => (sel === '.capture-card' ? cardB : null);

        const lightbox = createMockElement('div', { 'aria-hidden': 'true' });
        lightbox.hidden = true;
        const lightboxImage = createMockElement('img');
        const lightboxTitle = createMockElement('h2');
        const lightboxDesc = createMockElement('figcaption');
        const lightboxCounter = createMockElement('p');
        const closeBtn = createMockElement('button');
        const nextBtn = createMockElement('button');

        const menuBtn = createMockElement('button', { 'aria-expanded': 'false' });
        const drawer = createMockElement('div', { 'aria-hidden': 'true' });
        drawer.hidden = true;
        const drawerClose = createMockElement('button');
        const drawerLinkPrimary = createMockElement('a', { 'data-nav-target': 'proposta' });
        const drawerLinkSec = createMockElement('a', { 'data-nav-target': 'stack' });
        drawer.querySelectorAll = (sel) => (sel === '.nav-drawer-link' ? [drawerLinkPrimary, drawerLinkSec] : []);
        drawer.contains = (node) => [drawerClose, drawerLinkPrimary, drawerLinkSec].includes(node);

        const moreBtn = createMockElement('button', { 'aria-expanded': 'false' });
        const moreMenu = createMockElement('div');
        moreMenu.hidden = true;
        const moreLinkStack = createMockElement('a', { 'data-nav-target': 'stack' });
        moreMenu.querySelectorAll = (sel) => (sel === '.nav-menu-link' ? [moreLinkStack] : []);

        const navLinks = [
            createMockElement('a', { 'data-nav-target': 'proposta' }),
            moreLinkStack,
            drawerLinkPrimary,
            drawerLinkSec
        ];

        const navMockDoc = {
            activeElement: null,
            body: createMockElement('body'),
            querySelectorAll: (sel) => {
                if (sel === '[data-nav-target]') return navLinks;
                if (sel === '.capture-card') return [cardA, cardB];
                if (sel === '.asset-zoom-btn') return [zoomA, zoomB];
                return [];
            },
            getElementById: (id) => ({
                'showcase-menu-btn': menuBtn,
                'showcase-nav-drawer': drawer,
                'showcase-drawer-close': drawerClose,
                'showcase-more-btn': moreBtn,
                'showcase-more-menu': moreMenu,
                'showcase-lightbox': lightbox,
                'lightbox-image': lightboxImage,
                'lightbox-title': lightboxTitle,
                'lightbox-desc': lightboxDesc,
                'lightbox-counter': lightboxCounter,
                'lightbox-close': closeBtn,
                'lightbox-next': nextBtn
            }[id] || null),
            addEventListener: (type, handler) => {
                if (!docListeners.has(type)) docListeners.set(type, new Set());
                docListeners.get(type).add({ handler });
            }
        };

        for (const el of [menuBtn, drawerClose, drawerLinkPrimary, drawerLinkSec, moreBtn, moreLinkStack, zoomA, closeBtn]) {
            el.ownerDoc = navMockDoc;
        }

        const handle = initShowcase(navMockDoc);

        // Abre gaveta mobile, verifica foco e fecha com Escape retornando foco
        menuBtn.dispatchEvent({ type: 'click' });
        assert.equal(drawer.hidden, false);
        assert.equal(menuBtn.getAttribute('aria-expanded'), 'true');
        assert.equal(navMockDoc.activeElement, drawerClose);

        for (const entry of docListeners.get('keydown') || []) {
            entry.handler({ key: 'Escape', preventDefault: () => {} });
        }
        assert.equal(drawer.hidden, true);
        assert.equal(menuBtn.getAttribute('aria-expanded'), 'false');
        assert.equal(navMockDoc.activeElement, menuBtn);

        // Abre menu Mais, fecha com Escape retornando foco para #showcase-more-btn
        moreBtn.dispatchEvent({ type: 'click' });
        assert.equal(moreMenu.hidden, false);
        assert.equal(moreBtn.getAttribute('aria-expanded'), 'true');
        for (const entry of docListeners.get('keydown') || []) {
            entry.handler({ key: 'Escape', preventDefault: () => {} });
        }
        assert.equal(moreMenu.hidden, true);
        assert.equal(navMockDoc.activeElement, moreBtn);

        // ScrollSpy destaca destino secundario e o botao Mais
        setActiveNavTarget({
            links: navLinks,
            moreButton: moreBtn,
            moreLinks: [moreLinkStack],
            sectionId: 'stack'
        });
        assert.equal(moreLinkStack.getAttribute('aria-current'), 'location');
        assert.equal(moreBtn.classList.contains('is-active'), true);

        // Quando cardB esta oculto por filtro, Next no lightbox permanece no conjunto visivel (1 de 1)
        cardB.hidden = true;
        zoomA.dispatchEvent({ type: 'click' });
        assert.equal(lightboxCounter.textContent, '1 de 1');
        nextBtn.dispatchEvent({ type: 'click' });
        assert.equal(lightboxTitle.textContent, 'Visivel A');

        handle.destroy();
    });
});

describe('servidor estatico servindo a vitrine', () => {
    let server;
    let baseUrl;

    before(async () => {
        server = createStaticServer(ROOT_DIR);
        await new Promise((resolve) => {
            server.listen(0, '127.0.0.1', () => {
                baseUrl = `http://127.0.0.1:${server.address().port}`;
                resolve();
            });
        });
    });

    after(async () => {
        await new Promise((resolve) => server.close(resolve));
    });

    it('entrega docs/showcase/ e seus arquivos locais com HTTP 200 e cabecalhos seguros', async () => {
        const endpoints = [
            { url: '/docs/showcase/', type: 'text/html' },
            { url: '/docs/showcase/index.html', type: 'text/html' },
            { url: '/docs/showcase/styles.css', type: 'text/css' },
            { url: '/docs/showcase/showcase.js', type: 'application/javascript' },
            { url: '/docs/showcase/README.md', type: 'application/octet-stream' }
        ];

        for (const ep of endpoints) {
            const res = await fetch(`${baseUrl}${ep.url}`);
            assert.equal(res.status, 200, `Esperado HTTP 200 para ${ep.url}`);
            const contentType = res.headers.get('content-type') || '';
            assert.ok(contentType.includes(ep.type), `Content-Type inesperado em ${ep.url}: ${contentType}`);
            assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
            assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
        }
    });
});
