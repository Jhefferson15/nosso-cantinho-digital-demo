import { hydrateArt } from './components/art.js';
import { installGlobalErrorBoundary } from './components/error-boundary.js';
import { showConfirmDialog, showToast } from './components/feedback.js';
import { hydrateIcons } from './components/icons.js';
import { initPwaUi } from './components/pwa-ui.js';
import { bindSkipLink, closeShellOverlays, initShellNavigation } from './router/navigation.js';
import { loadPage, onNavigate } from './router/router.js';
import { appState } from './services/app-store.js';
import { pwaManager } from './services/pwa-manager.js';

document.addEventListener('DOMContentLoaded', () => {
    installGlobalErrorBoundary();
    appState.ensureInitialized();
    pwaManager.start();
    initPwaUi();
    bindSkipLink(document);

    const resetFeedback = document.getElementById('demo-reset-feedback');
    let resetFeedbackTimer = null;

    async function handleResetDemo() {
        const confirmed = await showConfirmDialog({
            title: 'Restaurar dados da demonstração',
            message: 'Restaurar todos os dados fictícios da demonstração para o estado inicial?',
            confirmLabel: 'Restaurar dados',
            cancelLabel: 'Cancelar',
            danger: true
        });
        if (!confirmed) {
            return;
        }

        const resetResult = appState.resetAll();
        if (!resetResult.ok) {
            showToast(resetResult.error.userMessage, 'error');
            return;
        }
        pwaManager.discardPending();

        if (resetFeedback) {
            if (resetFeedbackTimer) {
                clearTimeout(resetFeedbackTimer);
            }
            resetFeedback.textContent = 'Dados demo restaurados.';
            resetFeedbackTimer = setTimeout(() => {
                resetFeedback.textContent = '';
                resetFeedbackTimer = null;
            }, 3000);
        }
        showToast('Dados de demonstração restaurados.', 'success');
        loadPage();
    }

    initShellNavigation({ onResetDemo: handleResetDemo });
    hydrateIcons(document);
    hydrateArt(document);

    document.body.addEventListener('click', (e) => {
        const link = e.target.closest('[data-link]');
        if (link) {
            e.preventDefault();
            closeShellOverlays({ restoreFocus: false });
            onNavigate(link.getAttribute('href'));
        }
    });

    loadPage();
});
