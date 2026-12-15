import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/js/core/errors.js';
import { MomentsService } from '../src/js/moments/moments-service.js';
import { createMemoryStorageDriver } from '../src/js/repositories/storage-repository.js';
import { createAppStateContainer } from '../src/js/services/app-store.js';
import { createBujoService } from '../src/js/services/bujo-service.js';
import { createPlansService } from '../src/js/services/plans-service.js';

describe('camada de servicos e sincronizacao reativa com store e repositorios', () => {
    it('executa operacoes do BujoService atualizando store, persistencia e subscribers', () => {
        const storage = createMemoryStorageDriver();
        const refDate = new Date(2026, 7, 15);
        const appState = createAppStateContainer({ storage, referenceDate: refDate });
        const bujoService = createBujoService(appState);

        let notifications = 0;
        bujoService.subscribe(() => {
            notifications += 1;
        });

        const badTx = bujoService.addTransaction('2026-08', '', -10, 'expense');
        assert.equal(badTx.ok, false);
        assert.equal(badTx.error.code, ERROR_CODES.VALIDATION_ERROR);
        assert.equal(notifications, 0);

        const okLog = bujoService.addLogEntry('2026-08-15', '• Tarefa', 'Revisar ADRs');
        assert.equal(okLog.ok, true);
        assert.equal(notifications, 1);

        const okCol = bujoService.addCollection('Arquitetura');
        assert.equal(okCol.ok, true);
        assert.equal(bujoService.addCollectionItem('Arquitetura', 'Padrao Repositorio').ok, true);
        assert.equal(bujoService.saveFutureLog('2026-09', 'Meta de estudos').ok, true);
        assert.equal(bujoService.setMood('2026-08-15', 99).ok, false);
        assert.equal(bujoService.setMood('2026-08-15', 2).ok, true);
        assert.equal(bujoService.setGratitude('2026-08-15', 'invalido').ok, false);
        assert.equal(bujoService.setGratitude('2026-08-15', ['Dia produtivo', 'Boa leitura', '']).ok, true);

        const persistedBujo = JSON.parse(storage.getItem('nossoBujo'));
        assert.ok(persistedBujo.monthlyLogs['2026-08-15'].some((e) => e.text === 'Revisar ADRs'));
        assert.deepEqual(persistedBujo.collections.Arquitetura, ['Padrao Repositorio']);
        assert.equal(persistedBujo.futureLog['2026-09'], 'Meta de estudos');
        assert.equal(persistedBujo.moods['2026-08-15'], 2);
        assert.deepEqual(persistedBujo.gratitude['2026-08-15'], ['Dia produtivo', 'Boa leitura', '']);

        assert.equal(bujoService.setMood('2026-08-15', null).ok, true);
        assert.equal(bujoService.setGratitude('2026-08-15', null).ok, true);
        assert.equal(bujoService.getState().moods['2026-08-15'], undefined);
        assert.equal(bujoService.getState().gratitude['2026-08-15'], undefined);
    });

    it('realiza rollback automatico no store quando a persistencia falha com QuotaExceededError', () => {
        let shouldFailWrite = false;
        const inner = createMemoryStorageDriver();
        const flakyStorage = {
            getItem: (key) => inner.getItem(key),
            setItem: (key, val) => {
                if (shouldFailWrite) {
                    const err = new Error('Storage full');
                    err.name = 'QuotaExceededError';
                    throw err;
                }
                inner.setItem(key, val);
            }
        };

        const appState = createAppStateContainer({ storage: flakyStorage });
        const plansService = createPlansService(appState);
        const initialCount = plansService.getPlans().length;

        shouldFailWrite = true;
        const result = plansService.addPlan('Plano que nao pode ficar fantasma');
        assert.equal(result.ok, false);
        assert.equal(result.error.code, ERROR_CODES.STORAGE_WRITE_ERROR);
        assert.equal(plansService.getPlans().length, initialCount);
        assert.equal(appState.getState().meta.lastError.code, ERROR_CODES.STORAGE_WRITE_ERROR);
    });

    it('executa fluxo completo do PlansService incluindo importacao, exportacao e subtarefas', () => {
        const storage = createMemoryStorageDriver();
        const appState = createAppStateContainer({ storage });
        const plansService = createPlansService(appState);

        const added = plansService.addPlan('Implementar ADRs', '2026-12-20');
        assert.equal(added.ok, true);
        const newPlanId = added.data[0].id;

        assert.equal(plansService.addSubtask(newPlanId, 'Escrever ADR 0001').ok, true);
        const subtaskId = plansService.getPlans()[0].subtasks[0].id;

        assert.equal(plansService.toggleSubtask(newPlanId, subtaskId).ok, true);
        assert.equal(plansService.getPlans()[0].completed, true);

        const invalidImport = plansService.parseAndValidateImport('{json-quebrado');
        assert.equal(invalidImport.ok, false);
        assert.equal(invalidImport.error.code, ERROR_CODES.VALIDATION_ERROR);

        const validImport = plansService.parseAndValidateImport(
            JSON.stringify([{ id: 77, text: 'Importado', completed: false, subtasks: [] }])
        );
        assert.equal(validImport.ok, true);
        assert.equal(plansService.replacePlans(validImport.data).ok, true);
        assert.equal(plansService.getPlans().length, 1);

        const exported = plansService.exportPlansPayload(new Date(2026, 11, 14));
        assert.ok(exported.filename.startsWith('planos_demo_2026-12-14'));
        assert.ok(exported.content.includes('Importado'));

        // Bloqueia payloads maliciosos na importacao via servico
        const protoAttempt = plansService.parseAndValidateImport(
            '[{"text":"Teste","__proto__":{"isAdmin":true}}]'
        );
        assert.equal(protoAttempt.ok, false);
        assert.equal(protoAttempt.error.code, ERROR_CODES.VALIDATION_ERROR);
        assert.equal({}.isAdmin, undefined);

        const oversizedAttempt = plansService.parseAndValidateImport(
            `[{"text":"${'x'.repeat(270 * 1024)}"}]`
        );
        assert.equal(oversizedAttempt.ok, false);
        assert.equal(oversizedAttempt.error.code, ERROR_CODES.VALIDATION_ERROR);

        const deepAttempt = plansService.parseAndValidateImport(`${'['.repeat(15)}1${']'.repeat(15)}`);
        assert.equal(deepAttempt.ok, false);
        assert.equal(deepAttempt.error.code, ERROR_CODES.VALIDATION_ERROR);

        const badTypeAttempt = plansService.parseAndValidateImport(
            JSON.stringify([{ id: 1, text: 'Plano', completed: 'false', targetDate: '9999-99-99' }])
        );
        assert.equal(badTypeAttempt.ok, false);
        assert.equal(badTypeAttempt.error.code, ERROR_CODES.VALIDATION_ERROR);
    });

    it('mantem MomentsService sincronizado com appState em mutacoes e resetAll', () => {
        const storage = createMemoryStorageDriver();
        const appState = createAppStateContainer({ storage });
        const moments = new MomentsService({ stateContainer: appState });

        const observedLengths = [];
        moments.subscribe((list) => observedLengths.push(list.length));

        const created = moments.addMoment('./assets/img/momentos/momento-1.webp', 'Sincronizado');
        assert.ok(created);
        assert.equal(appState.getState().moments.some((m) => m.caption === 'Sincronizado'), true);

        appState.resetAll();
        assert.equal(moments.getMoments().some((m) => m.caption === 'Sincronizado'), false);
        assert.ok(observedLengths.length >= 2);
    });

    it('cobre operacoes completas de BujoService, PlansService, MomentsService (modo custom/erros) e appState', () => {
        const storage = createMemoryStorageDriver({
            nossoBujo: '{corrompido'
        });
        const logs = [];
        const logger = {
            warn: (msg, ctx) => logs.push(['warn', msg, ctx]),
            error: (msg, ctx) => logs.push(['error', msg, ctx])
        };
        const refDate = new Date(2026, 4, 15);
        const appState = createAppStateContainer({ storage, referenceDate: refDate, logger });
        const bujoService = createBujoService(appState);
        const plansService = createPlansService(appState);

        // Recuperacao automatica na inicializacao registra erro e limpa apos acao valida
        const initial = appState.ensureInitialized();
        assert.equal(initial.meta.lastError.code, ERROR_CODES.CORRUPTED_DATA_ERROR);
        assert.equal(logs.some((l) => l[0] === 'warn'), true);

        let storeEvents = 0;
        const unsub = appState.subscribe(() => {
            storeEvents += 1;
        });

        assert.equal(bujoService.getUserName(), 'Visitante Demo');
        assert.equal(bujoService.setUserName('Maria Demo').ok, true);
        assert.equal(bujoService.getUserName(), 'Maria Demo');
        assert.equal(appState.getState().meta.lastError, null);

        assert.equal(bujoService.addLogEntry('2026-05-15', '• Tarefa', 'Estudar').ok, true);
        assert.equal(bujoService.toggleLogEntry('2026-05-15', 0).ok, true);
        assert.equal(bujoService.addHabit('2026-05', 'Meditar', 2026, 4).ok, true);
        assert.equal(bujoService.toggleHabitDay('2026-05', 'Meditar', 0).ok, true);
        assert.equal(bujoService.addTransaction('2026-05', 'Extra', 100, 'income').ok, true);
        assert.equal(bujoService.deleteTransaction('2026-05', 0).ok, true);
        assert.equal(bujoService.addCollection('Jogos').ok, true);
        assert.equal(bujoService.addCollectionItem('Jogos', 'Xadrez').ok, true);
        assert.equal(bujoService.deleteCollectionItem('Jogos', 0).ok, true);
        assert.equal(bujoService.deleteCollection('Jogos').ok, true);
        assert.equal(bujoService.reset().ok, true);
        assert.equal(bujoService.getUserName(), 'Visitante Demo');

        // PlansService metodos completos
        const progress0 = plansService.getProgress();
        assert.ok(progress0.totalTasks > 0);
        const planId = plansService.getPlans()[0].id;
        assert.equal(plansService.editPlan(planId, 'Plano Atualizado').ok, true);
        assert.equal(plansService.togglePlan(planId).ok, true);
        assert.equal(plansService.togglePlan(999999).error.code, ERROR_CODES.NOT_FOUND_ERROR);
        assert.equal(plansService.addSubtask(planId, 'Etapa Extra').ok, true);
        const addedSub = plansService.getPlans().find((p) => p.id === planId).subtasks.at(-1);
        assert.equal(plansService.deleteSubtask(planId, addedSub.id).ok, true);
        assert.equal(plansService.reorderPlans([]).ok, true);
        assert.equal(plansService.reorderPlans(plansService.getPlans().map((p) => p.id).reverse()).ok, true);
        assert.equal(plansService.deletePlan(planId).ok, true);
        assert.equal(plansService.parseAndValidateImport('   ').error.code, ERROR_CODES.VALIDATION_ERROR);
        assert.equal(plansService.replacePlans([{ text: '' }]).error.code, ERROR_CODES.VALIDATION_ERROR);
        assert.equal(plansService.resetPlans().ok, true);
        const unsubPlans = plansService.subscribe(() => {});
        unsubPlans();

        // appState resetSlice desconhecido e clearError
        assert.equal(appState.resetSlice('inexistente').error.code, ERROR_CODES.STATE_ERROR);
        appState.clearError();
        unsub();
        assert.ok(storeEvents > 0);

        // MomentsService modo custom (storageKey + initialMoments) e falhas de gravacao
        let failMomentWrite = false;
        const inner = createMemoryStorageDriver();
        const customMomentsStorage = {
            getItem: (k) => inner.getItem(k),
            setItem: (k, v) => {
                if (failMomentWrite) {
                    const err = new Error('Quota');
                    err.name = 'QuotaExceededError';
                    throw err;
                }
                inner.setItem(k, v);
            }
        };
        const customMoments = new MomentsService({
            storage: customMomentsStorage,
            storageKey: 'customMoments',
            initialMoments: [
                { id: 10, imageUrl: './assets/img/momentos/momento-1.webp', caption: 'Custom 1', likes: 0, comments: [] }
            ]
        });
        assert.equal(customMoments.loadMoments().length, 1);
        assert.equal(customMoments.addLike(9999), null);
        assert.equal(customMoments.addComment(9999, 'Oi'), null);

        failMomentWrite = true;
        assert.equal(customMoments.addMoment('./assets/img/momentos/momento-2.webp', 'Falha'), null);
        assert.equal(customMoments.addLike(10), null);
        assert.equal(customMoments.addComment(10, 'Falha'), null);
        assert.equal(customMoments.getMoments()[0].likes, 0);
        failMomentWrite = false;
        assert.equal(customMoments.reset().length, 1);

        // appState resetSlice e resetAll quando persistencia falha
        let failAppWrite = false;
        const innerApp = createMemoryStorageDriver();
        const flakyAppDriver = {
            getItem: (k) => innerApp.getItem(k),
            setItem: (k, v) => {
                if (failAppWrite) {
                    const err = new Error('Quota');
                    err.name = 'QuotaExceededError';
                    throw err;
                }
                innerApp.setItem(k, v);
            }
        };
        const flakyContainer = createAppStateContainer({ storage: flakyAppDriver, logger });
        flakyContainer.ensureInitialized();
        failAppWrite = true;
        const failedResetSlice = flakyContainer.resetSlice('plans');
        assert.equal(failedResetSlice.ok, false);
        assert.equal(failedResetSlice.error.code, ERROR_CODES.STORAGE_WRITE_ERROR);

        const failedResetAll = flakyContainer.resetAll(refDate);
        assert.equal(failedResetAll.ok, false);
        assert.equal(failedResetAll.error.code, ERROR_CODES.STORAGE_WRITE_ERROR);

        // dispatchSliceAction com acao invalida retorna failResult sem quebrar container
        const invalidActionRes = flakyContainer.dispatchSliceAction('bujo', null);
        assert.equal(invalidActionRes.ok, false);
        assert.equal(invalidActionRes.error.code, ERROR_CODES.STATE_ERROR);
    });
});
