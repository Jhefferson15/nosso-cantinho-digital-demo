import { isValidBujoState, normalizeBujoState } from '../core/bujo-logic.js';
import { isValidMomentsList, sanitizeMomentsList, validateMomentsLimits } from '../core/moments-logic.js';
import { isValidStoredPlansList, sanitizeStoredPlansList } from '../core/plans-logic.js';
import {
    BUJO_STORAGE_KEY,
    MOMENTS_STORAGE_KEY,
    PLANS_STORAGE_KEY,
    createInitialBujoData,
    createInitialMomentsData,
    createInitialPlansData
} from '../services/demo-seed.js';
import { createEntityRepository, resolveStorageDriver } from './storage-repository.js';

/**
 * Cria o conjunto padronizado de repositorios de dominio da aplicacao.
 *
 * @param {{
 *   storage?: import('./storage-repository.js').StorageDriver|Storage|null,
 *   referenceDate?: Date
 * }} [options]
 */
export function createAppRepositories(options = {}) {
    const driver = resolveStorageDriver(options.storage);
    const getRefDate = () => options.referenceDate || new Date();

    const bujo = createEntityRepository({
        key: BUJO_STORAGE_KEY,
        driver,
        seedFactory: () => createInitialBujoData(getRefDate()),
        validate: isValidBujoState,
        sanitize: normalizeBujoState
    });

    const plans = createEntityRepository({
        key: PLANS_STORAGE_KEY,
        driver,
        seedFactory: () => createInitialPlansData(getRefDate()),
        validate: isValidStoredPlansList,
        sanitize: sanitizeStoredPlansList
    });

    const moments = createEntityRepository({
        key: MOMENTS_STORAGE_KEY,
        driver,
        seedFactory: () => createInitialMomentsData(),
        validate: isValidMomentsList,
        describeInvalid: (val) => validateMomentsLimits(val).error,
        sanitize: sanitizeMomentsList
    });

    function loadAll() {
        const bujoResult = bujo.load();
        const plansResult = plans.load();
        const momentsResult = moments.load();
        const errors = [bujoResult.error, plansResult.error, momentsResult.error].filter(Boolean);
        return {
            bujo: bujoResult.data,
            plans: plansResult.data,
            moments: momentsResult.data,
            errors
        };
    }

    function resetAll(referenceDate) {
        const targetDate = referenceDate || getRefDate();
        const bujoRes = bujo.save(createInitialBujoData(targetDate));
        const plansRes = plans.save(createInitialPlansData(targetDate));
        const momentsRes = moments.save(createInitialMomentsData());
        const errors = [bujoRes, plansRes, momentsRes].filter((r) => !r.ok).map((r) => r.error);
        return {
            ok: errors.length === 0,
            bujo: bujoRes.ok ? bujoRes.data : createInitialBujoData(targetDate),
            plans: plansRes.ok ? plansRes.data : createInitialPlansData(targetDate),
            moments: momentsRes.ok ? momentsRes.data : createInitialMomentsData(),
            errors
        };
    }

    return {
        driver,
        bujo,
        plans,
        moments,
        loadAll,
        resetAll
    };
}
