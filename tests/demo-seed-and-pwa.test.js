import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    BUJO_STORAGE_KEY,
    MOMENTS_STORAGE_KEY,
    PLANS_STORAGE_KEY,
    ensureDemoData,
    readOrSeedStorage,
    resetAllDemoData
} from '../src/js/services/demo-seed.js';
import { DEFAULT_DEMO_USER, enterDemoMode, resolveDemoUserName } from '../src/js/components/login.js';
import { formatAudioTime } from '../src/js/components/audio.js';
import { registerServiceWorker } from '../src/js/services/sw-register.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

function createMemoryStorage() {
    const store = new Map();
    return {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: (key) => store.delete(key)
    };
}

describe('demo-seed e integridade da demo PWA', () => {
    it('semeia bujo, plans e moments ficticios em pt-BR acentuado e permite reset', () => {
        const storage = createMemoryStorage();
        const refDate = new Date(2026, 5, 15);

        const seeded = ensureDemoData(storage, refDate);
        assert.equal(seeded.bujo.user.name, 'Visitante Demo');
        assert.ok(Object.keys(seeded.bujo.finances).length >= 6);
        assert.ok(Object.keys(seeded.bujo.habits['2026-06']).length >= 3);
        assert.equal(Object.hasOwn(seeded.bujo.habits['2026-06'], 'Hidratação'), true);
        assert.equal(seeded.bujo.finances[Object.keys(seeded.bujo.finances)[0]][0].description, 'Salário Demo');
        assert.ok(seeded.bujo.monthlyLogs['2026-06-15'].length >= 1);
        assert.equal(Object.keys(seeded.bujo.moods).length, 14);
        assert.equal(seeded.bujo.moods['2026-06-15'], 4);
        assert.ok(Object.values(seeded.bujo.moods).every((v) => v >= 1 && v <= 4));
        assert.equal(seeded.bujo.gratitude['2026-06-15'].length, 3);
        assert.ok(seeded.bujo.gratitude['2026-06-15'].every((item) => item.length > 0 && item.length <= 80));
        assert.ok(seeded.bujo.gratitude['2026-06-14'].some(Boolean));
        assert.ok(seeded.plans.length >= 2);
        assert.ok(seeded.moments.length >= 3);
        assert.ok(seeded.moments[0].caption.includes('café'));

        // Modifica dados e garante que ensureDemoData nao sobrescreve dados existentes
        const editedBujo = JSON.parse(storage.getItem(BUJO_STORAGE_KEY));
        editedBujo.user.name = 'Visitante Personalizado';
        storage.setItem(BUJO_STORAGE_KEY, JSON.stringify(editedBujo));
        storage.setItem(PLANS_STORAGE_KEY, JSON.stringify([{ id: 99, text: 'Custom', completed: false, subtasks: [] }]));

        const preserved = ensureDemoData(storage, refDate);
        assert.equal(preserved.bujo.user.name, 'Visitante Personalizado');
        assert.equal(preserved.plans[0].text, 'Custom');

        // Reset restaura todos os seeds iniciais
        const resetResult = resetAllDemoData(storage, refDate);
        assert.equal(resetResult.bujo.user.name, 'Visitante Demo');
        assert.equal(JSON.parse(storage.getItem(BUJO_STORAGE_KEY)).user.name, 'Visitante Demo');
        assert.equal(JSON.parse(storage.getItem(PLANS_STORAGE_KEY)).length, seeded.plans.length);
        assert.equal(JSON.parse(storage.getItem(MOMENTS_STORAGE_KEY)).length, seeded.moments.length);
    });

    it('permite entrada direta em modo demonstracao sem senha hardcoded', () => {
        const storage = createMemoryStorage();
        let navigatedTo = null;

        assert.equal(resolveDemoUserName('   '), DEFAULT_DEMO_USER);
        assert.equal(resolveDemoUserName('  Alex  '), 'Alex');

        const session = enterDemoMode({
            name: 'Alex',
            storage,
            navigate: (route) => {
                navigatedTo = route;
            }
        });

        assert.equal(session.visitorName, 'Alex');
        assert.equal(navigatedTo, '#/');
        assert.equal(JSON.parse(storage.getItem(BUJO_STORAGE_KEY)).user.name, 'Alex');
    });

    it('formata duracao de audio com seguranca', () => {
        assert.equal(formatAudioTime(0), '0:00');
        assert.equal(formatAudioTime(65), '1:05');
        assert.equal(formatAudioTime(Number.NaN), '0:00');
        assert.equal(formatAudioTime(-4), '0:00');
    });

    it('mantem manifest.json compativel com subdiretorio e com icones existentes', () => {
        const manifest = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'manifest.json'), 'utf8'));
        assert.equal(manifest.start_url, './');
        assert.equal(manifest.scope, './');
        assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);

        for (const icon of manifest.icons) {
            assert.ok(icon.src.startsWith('./assets/'));
            assert.equal(fs.existsSync(path.join(ROOT_DIR, icon.src)), true, `Icone ausente: ${icon.src}`);
        }
    });

    it('mantem sw.js versionado somente com arquivos locais existentes', () => {
        const swContent = fs.readFileSync(path.join(ROOT_DIR, 'sw.js'), 'utf8');
        const listMatch = swContent.match(/const urlsToCache = \[([\s\S]*?)\];/);
        assert.ok(listMatch, 'Lista urlsToCache nao encontrada em sw.js');

        const entries = [...listMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
        assert.ok(entries.length > 10);

        for (const entry of entries) {
            assert.equal(entry.startsWith('http'), false, `URL externa nao permitida no cache do SW: ${entry}`);
            assert.equal(entry.startsWith('/'), false, `Caminho absoluto quebraria em subdiretorio: ${entry}`);
            assert.ok(entry.startsWith('./'), `Caminho deve ser relativo (./): ${entry}`);

            const diskPath = entry === './' ? path.join(ROOT_DIR, 'index.html') : path.join(ROOT_DIR, entry);
            assert.equal(fs.existsSync(diskPath), true, `Arquivo listado no sw.js nao existe: ${entry}`);
        }

        const expectedMedia = [
            './assets/img/momentos/momento-1.webp',
            './assets/img/momentos/momento-2.webp',
            './assets/img/momentos/momento-3.webp',
            './assets/img/momentos/momento-4.webp',
            './assets/img/galeria/galeria-1.webp',
            './assets/img/galeria/galeria-2.webp',
            './assets/img/galeria/galeria-3.webp',
            './assets/img/galeria/galeria-4.webp'
        ];
        for (const mediaPath of expectedMedia) {
            assert.equal(entries.includes(mediaPath), true, `Imagem modelo ausente no precache do sw.js: ${mediaPath}`);
        }
        assert.equal(
            entries.some((entry) => /(?:momento|galeria)-[1-4]\.svg$/i.test(entry)),
            false,
            'sw.js nao deve precachear SVGs de modelo removidos'
        );
    });

    it('nao possui referencias a fotos antigas, placeholders externos ou senha hardcoded', () => {
        const galeriaHtml = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/galeria.html'), 'utf8');
        assert.equal(galeriaHtml.includes('via.placeholder.com'), false);
        assert.ok(galeriaHtml.includes('./assets/img/galeria/galeria-1.webp'));
        assert.match(galeriaHtml, /class="gallery-item-btn"[\s\S]*src="\.\/assets\/img\/galeria\/galeria-1\.webp"/);
        assert.equal(/(?:momento|galeria)-[1-4]\.svg/.test(galeriaHtml), false);

        const homeHtml = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/home.html'), 'utf8');
        assert.equal(/(?:momento|galeria)-[1-4]\.svg/.test(homeHtml), false);

        const momentosHtml = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/momentos.html'), 'utf8');
        assert.ok(momentosHtml.includes('<h1>Momentos</h1>'));
        assert.equal(/(?:momento|galeria)-[1-4]\.svg/.test(momentosHtml), false);

        const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
        assert.equal(/https?:\/\//.test(indexHtml), false, 'index.html nao deve carregar URLs externas');
        assert.ok(indexHtml.includes('id="media-viewer"'));

        const loginHtml = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/login.html'), 'utf8');
        assert.equal(/type\s*=\s*["']password["']/i.test(loginHtml), false);
        assert.ok(loginHtml.includes('id="demo-user-name"'));

        const loginJs = fs.readFileSync(path.join(ROOT_DIR, 'src/js/components/login.js'), 'utf8');
        assert.equal(/type\s*=\s*["']password["']/i.test(loginJs), false);
        assert.equal(/\bpassword\b/i.test(loginJs), false);
        assert.equal(/[!=]==?\s*["'](?!string["']|function["']|undefined["'])[^"']+["']/.test(loginJs), false);
        assert.equal(/["'](?!string["']|function["']|undefined["'])[^"']+["']\s*[!=]==?/.test(loginJs), false);
        assert.equal(/getElementById\([^)]*(?:pass|senha|secret|palavra)[^)]*\)/i.test(loginJs), false);

        const html404 = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/404.html'), 'utf8');
        assert.ok(html404.includes('Página não encontrada'));
        assert.equal(/type\s*=\s*["']password["']/i.test(html404), false);
    });

    it('recupera storage corrompido com seed valido e restaura todos os modulos apos mutacoes', () => {
        const storage = createMemoryStorage();
        const refDate = new Date(2026, 7, 10);

        storage.setItem(BUJO_STORAGE_KEY, '{json-invalido');
        const recovered = readOrSeedStorage(
            storage,
            BUJO_STORAGE_KEY,
            () => ({ user: { name: 'Visitante Demo' } }),
            (val) => Boolean(val && typeof val === 'object' && !Array.isArray(val))
        );
        assert.equal(recovered.user.name, 'Visitante Demo');

        const seededStorage = createMemoryStorage();
        ensureDemoData(seededStorage, refDate);
        const bujo = JSON.parse(seededStorage.getItem(BUJO_STORAGE_KEY));
        bujo.collections['Nova Colecao'] = ['Item A'];
        bujo.futureLog['2026-08'] = 'Plano alterado';
        bujo.moods['2026-08-10'] = 1;
        bujo.gratitude['2026-08-10'] = ['Mutacao', '', ''];
        seededStorage.setItem(BUJO_STORAGE_KEY, JSON.stringify(bujo));

        const plans = JSON.parse(seededStorage.getItem(PLANS_STORAGE_KEY));
        plans.push({ id: 999, text: 'Plano extra', completed: false, subtasks: [] });
        seededStorage.setItem(PLANS_STORAGE_KEY, JSON.stringify(plans));

        const moments = JSON.parse(seededStorage.getItem(MOMENTS_STORAGE_KEY));
        moments[0].likes = 99;
        seededStorage.setItem(MOMENTS_STORAGE_KEY, JSON.stringify(moments));

        const restored = resetAllDemoData(seededStorage, refDate);
        assert.equal(Object.hasOwn(restored.bujo.collections, 'Nova Colecao'), false);
        assert.equal(restored.bujo.moods['2026-08-10'], 4);
        assert.equal(restored.bujo.gratitude['2026-08-10'][0].includes('Café'), true);
        assert.equal(JSON.parse(seededStorage.getItem(PLANS_STORAGE_KEY)).some((p) => p.id === 999), false);
        assert.equal(JSON.parse(seededStorage.getItem(MOMENTS_STORAGE_KEY))[0].likes, 3);
    });

    it('nao utiliza window.alert, window.confirm ou window.prompt nos modulos de interface', () => {
        const jsRoot = path.join(ROOT_DIR, 'src/js');
        const stack = [jsRoot];
        while (stack.length > 0) {
            const current = stack.pop();
            for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
                const full = path.join(current, entry.name);
                if (entry.isDirectory()) {
                    stack.push(full);
                } else if (entry.name.endsWith('.js')) {
                    const source = fs.readFileSync(full, 'utf8');
                    assert.equal(
                        /\b(window\.)?(alert|confirm|prompt)\s*\(/.test(source),
                        false,
                        `Dialogo nativo encontrado em ${path.relative(ROOT_DIR, full)}`
                    );
                }
            }
        }
    });

    it('registra Service Worker relativo ./sw.js no evento load e tolera falhas sem quebrar', async () => {
        const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
        const prevWinDesc = Object.getOwnPropertyDescriptor(globalThis, 'window');

        try {
            const winBus = new EventTarget();
            Object.defineProperty(globalThis, 'window', { value: winBus, writable: true, configurable: true });
            Object.defineProperty(globalThis, 'navigator', { value: {}, writable: true, configurable: true });
            registerServiceWorker(); // no-op sem serviceWorker

            const registeredPaths = [];
            let shouldReject = false;
            Object.defineProperty(globalThis, 'navigator', {
                value: {
                    serviceWorker: {
                        register: (swPath) => {
                            registeredPaths.push(swPath);
                            return shouldReject
                                ? Promise.reject(new Error('SW indisponivel'))
                                : Promise.resolve({ scope: './' });
                        }
                    }
                },
                writable: true,
                configurable: true
            });

            registerServiceWorker();
            winBus.dispatchEvent(new Event('load'));
            await Promise.resolve();
            assert.deepEqual(registeredPaths, ['./sw.js']);

            shouldReject = true;
            registerServiceWorker();
            winBus.dispatchEvent(new Event('load'));
            await Promise.resolve();
            assert.deepEqual(registeredPaths, ['./sw.js', './sw.js']);
        } finally {
            if (prevNavDesc) Object.defineProperty(globalThis, 'navigator', prevNavDesc);
            else delete globalThis.navigator;
            if (prevWinDesc) Object.defineProperty(globalThis, 'window', prevWinDesc);
            else delete globalThis.window;
        }
    });
});
