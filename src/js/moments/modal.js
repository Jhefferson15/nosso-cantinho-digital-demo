import { showToast } from '../components/feedback.js';
import { createModalController } from '../components/modal-a11y.js';
import { safeResetForm } from '../core/dom-helpers.js';
import { AppError, ERROR_CODES, toUserErrorMessage } from '../core/errors.js';
import { createEventScope } from '../core/lifecycle.js';
import { createLogger } from '../core/logger.js';
import { sanitizeMediaUrl } from '../core/sanitize-logic.js';
import { setFab } from '../router/navigation.js';
import { momentsService } from './moments-service.js';

const logger = createLogger('moments-modal');
const MAX_MOMENT_IMAGE_BYTES = 1536 * 1024;
const MAX_CAPTION_LENGTH = 240;

const ALLOWED_IMAGE_MIME_TYPES = new Set([
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'image/avif'
]);

export function initModal({ signal } = {}) {
    const desktopAddBtn = document.getElementById('desktop-add-moment-btn');
    const legacyFab = document.getElementById('fab-add-moment');
    const modal = document.getElementById('add-moment-modal');

    if (!modal) {
        logger.error('Modal de novo momento (#add-moment-modal) não encontrado.');
        return () => {};
    }

    const scope = createEventScope(signal);
    const closeModalBtn = document.getElementById('close-modal-btn');
    const uploadForm = document.getElementById('upload-form');
    const imageInput = document.getElementById('image-input');
    const captionInput = document.getElementById('caption-input');
    const captionCounter = document.getElementById('caption-counter');
    const previewWrap = document.getElementById('upload-preview-wrap');
    const previewImg = document.getElementById('upload-preview-img');
    const cancelBtn = document.getElementById('upload-cancel-btn');

    function resetFormUi() {
        safeResetForm(uploadForm);
        if (previewWrap) {
            previewWrap.classList.add('hidden');
        }
        if (captionCounter) {
            captionCounter.textContent = `0 / ${MAX_CAPTION_LENGTH}`;
        }
    }

    const modalController = createModalController({
        modalElement: modal,
        closeButton: closeModalBtn,
        closeOnBackdrop: true,
        openClass: 'visible',
        hiddenClass: 'hidden',
        signal: scope.signal,
        onClose: resetFormUi
    });

    function openAddMomentModal(returnFocusTo = desktopAddBtn || document.getElementById('app-fab')) {
        modalController.open({
            returnFocusTo,
            initialFocus: imageInput || closeModalBtn
        });
    }

    setFab({
        label: 'Novo momento',
        onClick: (_event, fabEl) => openAddMomentModal(fabEl)
    });

    if (legacyFab) {
        scope.on(legacyFab, 'click', () => openAddMomentModal(legacyFab));
    }
    if (desktopAddBtn) {
        scope.on(desktopAddBtn, 'click', () => openAddMomentModal(desktopAddBtn));
    }
    if (cancelBtn) {
        scope.on(cancelBtn, 'click', () => modalController.close({ restoreFocus: true }));
    }

    if (captionInput && captionCounter) {
        scope.on(captionInput, 'input', () => {
            const len = captionInput.value.length;
            captionCounter.textContent = `${len} / ${MAX_CAPTION_LENGTH}`;
        });
    }

    if (imageInput && previewWrap && previewImg && typeof FileReader === 'function') {
        scope.on(imageInput, 'change', () => {
            const file = imageInput.files?.[0];
            if (!file) {
                previewWrap.classList.add('hidden');
                return;
            }
            if (file.type && !ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
                previewWrap.classList.add('hidden');
                return;
            }
            if (typeof file.size === 'number' && file.size > MAX_MOMENT_IMAGE_BYTES) {
                previewWrap.classList.add('hidden');
                return;
            }
            const reader = new FileReader();
            reader.onload = (ev) => {
                if (scope.isAborted()) return;
                const safe = sanitizeMediaUrl(ev.target?.result);
                if (safe) {
                    previewImg.src = safe;
                    previewWrap.classList.remove('hidden');
                }
            };
            reader.readAsDataURL(file);
        });
    }

    if (uploadForm) {
        scope.on(uploadForm, 'submit', (e) => {
            e.preventDefault();
            const imageFile = imageInput?.files?.[0];
            const caption = captionInput ? captionInput.value : '';

            if (!imageFile) {
                showToast('Selecione uma imagem antes de enviar.', 'error');
                imageInput?.focus();
                return;
            }

            if (imageFile.type && !ALLOWED_IMAGE_MIME_TYPES.has(imageFile.type.toLowerCase())) {
                showToast('Formato de imagem não suportado. Use PNG, JPG, GIF, WebP ou AVIF.', 'error');
                imageInput?.focus();
                return;
            }

            if (typeof imageFile.size === 'number' && imageFile.size > MAX_MOMENT_IMAGE_BYTES) {
                showToast('A imagem excede o limite de 1,5 MB para armazenamento local.', 'error');
                imageInput?.focus();
                return;
            }

            const reader = new FileReader();
            reader.onerror = () => {
                if (scope.isAborted()) return;
                showToast(
                    toUserErrorMessage(new AppError(ERROR_CODES.STORAGE_READ_ERROR, 'Não foi possível ler o arquivo de imagem.')),
                    'error'
                );
            };
            reader.onload = (event) => {
                if (scope.isAborted()) return;
                const created = momentsService.addMoment(event.target?.result, caption);
                if (!created) {
                    const lastErr = typeof momentsService.getLastError === 'function' ? momentsService.getLastError() : null;
                    showToast(lastErr?.userMessage || 'Não foi possível validar a imagem selecionada.', 'error');
                    return;
                }
                modalController.close({ restoreFocus: true, triggerCallback: false });
                resetFormUi();
                document.dispatchEvent(new CustomEvent('momentsUpdated'));
                showToast('Momento adicionado localmente.', 'success');
            };
            reader.readAsDataURL(imageFile);
        });
    }

    return scope.dispose;
}
