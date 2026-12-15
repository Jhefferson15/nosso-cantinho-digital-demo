import { createEventScope } from '../core/lifecycle.js';
import { openMediaViewer } from './media-viewer.js';

export function initLightbox({ signal } = {}) {
    const galleryGrid = document.querySelector('.gallery-grid-page');
    const galleryButtons = Array.from(document.querySelectorAll('.gallery-item-btn'));
    if (galleryButtons.length === 0) return () => {};

    const scope = createEventScope(signal);
    const items = galleryButtons.map((button) => {
        const img = button.querySelector('img');
        const card = button.closest('.gallery-card');
        const figcaption = card?.querySelector('.gallery-card-caption')?.textContent?.trim() || '';
        return {
            src: img?.getAttribute?.('src') || img?.src || '',
            alt: img?.alt || figcaption || 'Imagem da galeria',
            caption: figcaption || img?.alt || 'Imagem da galeria'
        };
    });

    function openAt(index, triggerButton) {
        openMediaViewer({
            items,
            startIndex: index,
            triggerEl: triggerButton
        });
    }

    if (galleryGrid) {
        scope.on(galleryGrid, 'click', (e) => {
            const button = e.target.closest('.gallery-item-btn');
            if (!button) return;
            const index = galleryButtons.indexOf(button);
            if (index !== -1) {
                openAt(index, button);
            }
        });
    } else {
        galleryButtons.forEach((button, index) => {
            scope.on(button, 'click', () => openAt(index, button));
        });
    }

    return scope.dispose;
}
