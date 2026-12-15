import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ICON_DEFINITIONS, createSvgIcon, hydrateIcons } from '../src/js/components/icons.js';
import { ART_DEFINITIONS, createArt, hydrateArt } from '../src/js/components/art.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

function walkFiles(dir, extFilter) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            out.push(...walkFiles(full, extFilter));
        } else if (extFilter(entry.name)) {
            out.push(full);
        }
    }
    return out;
}

function createMockSvgDom() {
    const createNode = (tag) => {
        const attrs = new Map();
        const children = [];
        const node = {
            tagName: tag.toUpperCase(),
            children,
            parentNode: null,
            setAttribute(k, v) {
                attrs.set(String(k), String(v));
            },
            getAttribute(k) {
                return attrs.has(String(k)) ? attrs.get(String(k)) : null;
            },
            hasAttribute(k) {
                return attrs.has(String(k));
            },
            appendChild(child) {
                child.parentNode = node;
                children.push(child);
                return child;
            },
            querySelectorAll() {
                return [];
            },
            serialize() {
                const attrStr = [...attrs.entries()].map(([k, v]) => `${k}="${v}"`).join(' ');
                const inner = children.map((c) => c.serialize()).join('');
                return inner ? `<${tag} ${attrStr}>${inner}</${tag}>` : `<${tag} ${attrStr}/>`;
            }
        };
        return node;
    };

    return {
        createElementNS(_ns, tag) {
            return createNode(tag);
        },
        createElement(tag) {
            return createNode(tag);
        }
    };
}

describe('Sistema de icones pen-24 e vinhetas art.js', () => {
    it('garante orcamento de formas, camadas sem stroke em wash e ausencia de #000 em runtime', () => {
        const mockDoc = createMockSvgDom();
        const iconNames = Object.keys(ICON_DEFINITIONS);
        assert.ok(iconNames.length >= 60);

        for (const name of iconNames) {
            const shapes = ICON_DEFINITIONS[name];
            assert.ok(Array.isArray(shapes) && shapes.length >= 1, `Icone vazio: ${name}`);
            assert.ok(shapes.length <= 6, `Icone ${name} excede 6 formas (${shapes.length})`);

            for (const shape of shapes) {
                if (shape.layer === 'wash') {
                    assert.equal(shape.attrs?.stroke, undefined, `Camada wash em ${name} nao deve declarar stroke`);
                }
            }

            const svg = createSvgIcon(name, { className: 'icon--24', doc: mockDoc });
            const serialized = svg.serialize();
            assert.ok(serialized.length <= 800, `SVG serializado de ${name} muito grande (${serialized.length} bytes)`);
            assert.equal(/#000\b/.test(serialized), false, `Hex #000 nao permitido no SVG de runtime: ${name}`);
        }
    });

    it('mantem todos os [data-icon] e createSvgIcon(...) do repositorio presentes em ICON_DEFINITIONS', () => {
        const targetFiles = [
            path.join(ROOT_DIR, 'index.html'),
            ...walkFiles(path.join(ROOT_DIR, 'src'), (f) => f.endsWith('.html') || f.endsWith('.js'))
        ];

        for (const file of targetFiles) {
            const content = fs.readFileSync(file, 'utf8');
            const rel = path.relative(ROOT_DIR, file);

            for (const match of content.matchAll(/data-icon=["']([^"']+)["']/g)) {
                const iconName = match[1];
                assert.equal(
                    Object.hasOwn(ICON_DEFINITIONS, iconName),
                    true,
                    `data-icon="${iconName}" em ${rel} nao existe em ICON_DEFINITIONS`
                );
            }

            for (const match of content.matchAll(/createSvgIcon\(\s*['"]([^'"]+)['"]/g)) {
                const iconName = match[1];
                assert.equal(
                    Object.hasOwn(ICON_DEFINITIONS, iconName),
                    true,
                    `createSvgIcon('${iconName}') em ${rel} nao existe em ICON_DEFINITIONS`
                );
            }
        }
    });

    it('valida vinhetas de estado vazio e composicao de login em ART_DEFINITIONS', () => {
        const mockDoc = createMockSvgDom();
        for (const [name, def] of Object.entries(ART_DEFINITIONS)) {
            assert.match(def.viewBox, /^\d+ \d+ \d+ \d+$/);
            assert.ok(Array.isArray(def.shapes) && def.shapes.length >= 2);
            const svg = createArt(name, { doc: mockDoc });
            const serialized = svg.serialize();
            assert.equal(/#000\b/.test(serialized), false, `Hex #000 nao permitido na vinheta: ${name}`);
        }

        const htmlAndJs = walkFiles(path.join(ROOT_DIR, 'src'), (f) => f.endsWith('.html') || f.endsWith('.js'));
        for (const file of htmlAndJs) {
            const content = fs.readFileSync(file, 'utf8');
            const rel = path.relative(ROOT_DIR, file);
            for (const match of content.matchAll(/(?:data-art=|createArt\()\s*['"]([^'"]+)['"]/g)) {
                const artName = match[1];
                assert.equal(
                    Object.hasOwn(ART_DEFINITIONS, artName),
                    true,
                    `Arte '${artName}' em ${rel} nao existe em ART_DEFINITIONS`
                );
            }
        }

        // Smoke hydrateIcons / hydrateArt com slots seguros
        const root = {
            replaced: [],
            querySelectorAll(sel) {
                if (sel === '[data-icon]') {
                    return [
                        {
                            tagName: 'SPAN',
                            getAttribute: (a) => ({ 'data-icon': 'home', class: 'app-icon-slot icon--24' }[a] || null),
                            replaceWith(node) {
                                root.replaced.push(node.getAttribute('class'));
                            }
                        }
                    ];
                }
                if (sel === '[data-art]') {
                    return [
                        {
                            tagName: 'SPAN',
                            getAttribute: (a) => ({ 'data-art': 'empty-log', class: 'app-art-slot' }[a] || null),
                            replaceWith(node) {
                                root.replaced.push(node.getAttribute('class'));
                            }
                        }
                    ];
                }
                return [];
            }
        };
        assert.equal(hydrateIcons(root, mockDoc), 1);
        assert.equal(hydrateArt(root, mockDoc), 1);
        assert.equal(root.replaced.length, 2);
    });

    it('mantem todos os icones UI estaticos em assets/icons/ui/ coerentes e precacheados no sw.js', () => {
        const uiDir = path.join(ROOT_DIR, 'assets/icons/ui');
        const svgFiles = fs.readdirSync(uiDir).filter((f) => f.endsWith('.svg'));
        assert.ok(svgFiles.length >= 97);

        for (const moodIcon of ['mood-1.svg', 'mood-2.svg', 'mood-3.svg', 'mood-4.svg', 'mood-none.svg']) {
            assert.equal(svgFiles.includes(moodIcon), true, `Icone estatico P5 ausente: ${moodIcon}`);
        }
        assert.equal(Object.hasOwn(ART_DEFINITIONS, 'empty-gratitude'), true);

        const swContent = fs.readFileSync(path.join(ROOT_DIR, 'sw.js'), 'utf8');
        for (const file of svgFiles) {
            const raw = fs.readFileSync(path.join(uiDir, file), 'utf8');
            assert.ok(raw.includes('viewBox="0 0 24 24"'), `SVG estatico sem viewBox padrao: ${file}`);
            assert.equal(raw.includes('ic-wash'), false, `SVG estatico deve ser monocromatico sem camada wash: ${file}`);
            assert.equal(
                swContent.includes(`./assets/icons/ui/${file}`),
                true,
                `SVG ${file} deve constar no precache do sw.js`
            );
        }
    });
});
