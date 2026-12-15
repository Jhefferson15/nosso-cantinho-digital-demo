import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/js/core/errors.js';
import { createAppRepositories } from '../src/js/repositories/app-repositories.js';
import {
    createBrowserStorageDriver,
    createEntityRepository,
    createMemoryStorageDriver,
    resolveStorageDriver
} from '../src/js/repositories/storage-repository.js';

describe('camada de repositorio e adaptadores de persistencia', () => {
    it('cria driver em memoria e isola objetos lidos e gravados por clone', () => {
        const driver = createMemoryStorageDriver();
        const repo = createEntityRepository({
            key: 'testeRepo',
            driver,
            seedFactory: () => ({ items: ['A'] }),
            validate: (val) => Boolean(val && Array.isArray(val.items))
        });

        assert.equal(repo.exists(), false);
        const firstLoad = repo.load();
        assert.equal(firstLoad.source, 'seed');
        assert.deepEqual(firstLoad.data, { items: ['A'] });
        assert.equal(repo.exists(), true);

        firstLoad.data.items.push('MUTACAO_EXTERNA');
        assert.deepEqual(repo.read(), { items: ['A'] });

        const saveResult = repo.save({ items: ['A', 'B'] });
        assert.equal(saveResult.ok, true);
        assert.deepEqual(repo.read(), { items: ['A', 'B'] });
    });

    it('recupera automaticamente JSON corrompido e schema invalido com seed seguro', () => {
        const driver = createMemoryStorageDriver({
            chaveCorrompida: '{invalido',
            chaveSchemaInvalido: JSON.stringify({ invalido: true })
        });

        const corruptedRepo = createEntityRepository({
            key: 'chaveCorrompida',
            driver,
            seedFactory: () => ({ ok: true }),
            validate: (v) => Boolean(v && v.ok === true)
        });
        const recoveredJson = corruptedRepo.load();
        assert.equal(recoveredJson.source, 'recovered');
        assert.equal(recoveredJson.error.code, ERROR_CODES.CORRUPTED_DATA_ERROR);
        assert.deepEqual(recoveredJson.data, { ok: true });

        const invalidSchemaRepo = createEntityRepository({
            key: 'chaveSchemaInvalido',
            driver,
            seedFactory: () => [{ id: 1 }],
            validate: (v) => Array.isArray(v)
        });
        const recoveredSchema = invalidSchemaRepo.load();
        assert.equal(recoveredSchema.source, 'recovered');
        assert.equal(recoveredSchema.error.code, ERROR_CODES.CORRUPTED_DATA_ERROR);
        assert.deepEqual(recoveredSchema.data, [{ id: 1 }]);
    });

    it('normaliza QuotaExceededError em STORAGE_WRITE_ERROR sem quebrar o chamador', () => {
        const failingDriver = {
            getItem: () => null,
            setItem: () => {
                const quotaError = new Error('Quota exceeded');
                quotaError.name = 'QuotaExceededError';
                throw quotaError;
            }
        };

        const repo = createEntityRepository({
            key: 'quotaKey',
            driver: createBrowserStorageDriver(failingDriver),
            seedFactory: () => ({ value: 1 }),
            validate: (v) => Boolean(v && typeof v === 'object')
        });

        const saveRes = repo.save({ value: 2 });
        assert.equal(saveRes.ok, false);
        assert.equal(saveRes.error.code, ERROR_CODES.STORAGE_WRITE_ERROR);

        assert.throws(() => repo.write({ value: 2 }), (err) => err.code === ERROR_CODES.STORAGE_WRITE_ERROR);
        assert.equal(resolveStorageDriver(null), null);
    });

    it('coordena repositorios da aplicacao (bujo, plans, moments) com sanitizacao e resetAll', () => {
        const driver = createMemoryStorageDriver();
        driver.setItem(
            'nossoMoments',
            JSON.stringify([
                { id: 1, imageUrl: 'javascript:alert(1)', caption: 'Malicioso', likes: 0, comments: [] },
                { id: 2, imageUrl: './assets/img/momentos/momento-1.webp', caption: 'Seguro', likes: 1, comments: [] }
            ])
        );

        const refDate = new Date(2026, 4, 10);
        const repos = createAppRepositories({ storage: driver, referenceDate: refDate });
        const loaded = repos.loadAll();

        assert.equal(loaded.bujo.user.name, 'Visitante Demo');
        assert.ok(loaded.plans.length >= 2);
        assert.equal(loaded.moments.length, 1);
        assert.equal(loaded.moments[0].caption, 'Seguro');

        const resetRes = repos.resetAll(refDate);
        assert.equal(resetRes.ok, true);
        assert.ok(resetRes.moments.length >= 3);
    });

    it('recupera automaticamente storage com chaves de prototipo ou schema adulterado de planos', () => {
        const driver = createMemoryStorageDriver({
            nossoBujo: '{"__proto__":{"polluted":true},"user":{"name":"Evil"}}',
            ourPlans: JSON.stringify([{ id: 1, text: 'Plano', completed: 'false', extra: 1 }])
        });

        const repos = createAppRepositories({ storage: driver, referenceDate: new Date(2026, 6, 10) });
        const loaded = repos.loadAll();

        assert.equal({}.polluted, undefined);
        assert.equal(loaded.bujo.user.name, 'Visitante Demo');
        assert.ok(loaded.plans.length >= 2);
        assert.equal(loaded.errors.length, 2);
    });

    it('preserva compatibilidade com backups antigos sem moods/gratitude e sanitiza backups novos', () => {
        const legacyDriver = createMemoryStorageDriver({
            nossoBujo: JSON.stringify({
                user: { name: 'Backup Antigo' },
                collections: { Livros: ['Duna'] },
                monthlyLogs: {},
                habits: {},
                finances: {},
                futureLog: { '2026-12': 'Fechar o ano' }
            })
        });
        const legacyRepos = createAppRepositories({ storage: legacyDriver, referenceDate: new Date(2026, 11, 14) });
        const legacyLoaded = legacyRepos.loadAll();
        assert.equal(legacyLoaded.errors.length, 0);
        assert.equal(legacyLoaded.bujo.user.name, 'Backup Antigo');
        assert.deepEqual(legacyLoaded.bujo.collections, { Livros: ['Duna'] });
        assert.deepEqual(legacyLoaded.bujo.moods, {});
        assert.deepEqual(legacyLoaded.bujo.gratitude, {});

        const newDriver = createMemoryStorageDriver({
            nossoBujo: JSON.stringify({
                user: { name: 'Backup Novo' },
                moods: { '2026-12-14': 4, '2026-02-30': 3, '2026-12-10': 9 },
                gratitude: {
                    '2026-12-14': ['Cafe', 'Caminhada'],
                    '2026-12-13': ['', '', '']
                }
            })
        });
        const newRepos = createAppRepositories({ storage: newDriver, referenceDate: new Date(2026, 11, 14) });
        const newLoaded = newRepos.loadAll();
        assert.equal(newLoaded.errors.length, 0);
        assert.deepEqual(newLoaded.bujo.moods, { '2026-12-14': 4 });
        assert.deepEqual(newLoaded.bujo.gratitude, { '2026-12-14': ['Cafe', 'Caminhada', ''] });
    });

    it('cobre driver nulo, falhas de leitura/remocao, validacao na gravacao e reset parcial', () => {
        assert.throws(() => createEntityRepository({ key: '  ', driver: null, seedFactory: () => ({}) }), (e) => e.code === ERROR_CODES.STATE_ERROR);
        assert.throws(() => createEntityRepository({ key: 'k', driver: null }), (e) => e.code === ERROR_CODES.STATE_ERROR);

        assert.equal(createBrowserStorageDriver({}), null);
        const noRemoveDriver = createBrowserStorageDriver({
            getItem: () => null,
            setItem: () => {}
        });
        noRemoveDriver.removeItem('k');

        const mem = createMemoryStorageDriver({ inicial: { ok: true } });
        assert.equal(mem.getItem('inicial'), '{"ok":true}');
        mem.removeItem('inicial');
        assert.equal(mem.getItem('inicial'), null);

        // resolveStorageDriver sem argumento em Node (sem globalThis.localStorage) retorna null com seguranca
        assert.equal(resolveStorageDriver(), null);

        const nullRepo = createEntityRepository({
            key: 'nullRepo',
            driver: null,
            seedFactory: () => ({ items: [] }),
            validate: (v) => Boolean(v && Array.isArray(v.items))
        });
        assert.equal(nullRepo.exists(), false);
        assert.equal(nullRepo.load().source, 'seed');
        assert.equal(nullRepo.save('invalido').error.code, ERROR_CODES.VALIDATION_ERROR);
        assert.equal(nullRepo.save({ items: ['a'] }).ok, true);
        assert.equal(nullRepo.reset().ok, true);

        const readFailDriver = {
            getItem: () => {
                throw new Error('Falha de leitura');
            },
            setItem: () => {
                const err = new Error('Disk full');
                err.name = 'QuotaExceededError';
                throw err;
            }
        };
        const flakyRepo = createEntityRepository({
            key: 'flaky',
            driver: readFailDriver,
            seedFactory: () => ({ ok: true }),
            validate: (v) => Boolean(v && v.ok)
        });
        assert.equal(flakyRepo.exists(), false);
        const loadFail = flakyRepo.load();
        assert.equal(loadFail.source, 'recovered');
        assert.equal(loadFail.error.code, ERROR_CODES.STORAGE_READ_ERROR);
        const resetFail = flakyRepo.reset();
        assert.equal(resetFail.ok, false);
        assert.equal(resetFail.error.code, ERROR_CODES.STORAGE_WRITE_ERROR);

        const appsWithWriteError = createAppRepositories({
            storage: {
                getItem: () => null,
                setItem: () => {
                    const err = new Error('Quota');
                    err.name = 'QuotaExceededError';
                    throw err;
                }
            }
        });
        const resetAllFail = appsWithWriteError.resetAll(new Date(2026, 6, 10));
        assert.equal(resetAllFail.ok, false);
        assert.equal(resetAllFail.errors.length, 3);
    });
});
