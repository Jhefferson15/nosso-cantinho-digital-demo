import { onNavigate } from '../router/navigation.js';
import { BUJO_STORAGE_KEY, ensureDemoData, getSafeStorage } from '../services/demo-seed.js';
import { bujoService } from '../services/bujo-service.js';
import { createEventScope } from '../core/lifecycle.js';
import { showToast } from './feedback.js';

export const DEFAULT_DEMO_USER = 'Visitante Demo';

/**
 * Normaliza o nome de exibicao para entrada direta em modo demonstracao.
 *
 * @param {string} rawName
 * @returns {string}
 */
export function resolveDemoUserName(rawName) {
    if (typeof rawName !== 'string') return DEFAULT_DEMO_USER;
    const trimmed = rawName.trim();
    return trimmed || DEFAULT_DEMO_USER;
}

/**
 * Inicia sessao no modo demonstracao sem exigir senha e atualiza o perfil local.
 *
 * @param {{ name?: string, storage?: Storage|null, navigate?: (path: string) => void }} [options]
 * @returns {{ visitorName: string, targetRoute: string }}
 */
export function enterDemoMode(options = {}) {
    const visitorName = resolveDemoUserName(options.name);

    if (options.storage !== undefined) {
        const storage = getSafeStorage(options.storage);
        const { bujo } = ensureDemoData(storage);
        bujo.user = { ...(bujo.user || {}), name: visitorName };
        if (storage) {
            storage.setItem(BUJO_STORAGE_KEY, JSON.stringify(bujo));
        }
    } else {
        const result = bujoService.setUserName(visitorName);
        if (!result.ok && result.error) {
            showToast(result.error.userMessage, 'error');
        }
    }

    const targetRoute = '#/';
    const navigateFn = typeof options.navigate === 'function' ? options.navigate : onNavigate;
    navigateFn(targetRoute);

    return { visitorName, targetRoute };
}

export function initLoginPage({ signal } = {}) {
    const loginForm = document.getElementById('login-form');
    if (!loginForm) return () => {};

    const scope = createEventScope(signal);
    const nameInput = document.getElementById('demo-user-name');

    scope.on(loginForm, 'submit', (event) => {
        event.preventDefault();
        enterDemoMode({ name: nameInput ? nameInput.value : DEFAULT_DEMO_USER });
    });

    return scope.dispose;
}
